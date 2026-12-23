import { and, count, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';

import {
  ChatModelCircuitBreaker,
  ChatProviderError,
  OpenAICompatibleChatProvider,
  ProviderFailoverChatProvider,
  type ChatCompletionInput,
  type ChatProvider,
} from '@/core/ai/chat';
import { KieChatProvider } from '@/core/ai/kie-chat';
import { OpenCodeChatProvider } from '@/core/ai/opencode-chat';
import { HttpAnimationOrchestrator } from '@/core/animation-orchestrator';
import { HttpAnimationRenderer } from '@/core/animation-renderer';
import { db } from '@/core/db';
import {
  animationModelPolicies,
  canUseAnimationModel,
  decideAnimationModelAccess,
  FREE_AUTO_MODEL_TARGETS,
  getAnimationModelPolicy,
  getAnimationReasoningEffort,
  PRO_AUTO_MODEL_TARGETS,
  type AnimationAccessTier,
  type AnimationModelPolicy,
} from '@/config/animation-models';
import {
  aiTask,
  animationGenerationLease,
  chat,
  user,
} from '@/config/db/schema';
import { AnimationConflictError } from '@/modules/animations/service';
import type { ConfigMap } from '@/modules/config/service';
import { getBalance } from '@/modules/credits/service';
import { getAnimationAccessTier } from '@/modules/subscriptions/service';
import type {
  AnimationModelCatalog,
  AnimationModelChoice,
  AnimationModelOption,
  AnimationRenderDelivery,
  AnimationSubject,
} from '@/lib/animation';
import {
  animationProductionModeSchema,
  createDefaultRingEscapeScenarioConfig,
  type AnimationProductionMode,
  type AnimationSimulationScenarioConfig,
} from '@/lib/animation-simulation';
import { getUuid } from '@/lib/hash';

const subjects = new Set<AnimationSubject>([
  'general',
  'math',
  'physics',
  'computer-science',
  'biology',
  'chemistry',
  'economics',
]);

const modelChoices = new Set<AnimationModelChoice>(['auto', 'kie', 'deepseek']);

export class AnimationApiError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'PRO_REQUIRED'
      | 'MODEL_UNAVAILABLE'
      | 'INVALID_MODEL'
      | 'INVALID_PRODUCTION_MODE'
      | 'INSUFFICIENT_CREDITS'
      | 'CAPACITY_LIMIT'
      | 'DAILY_LIMIT'
      | 'FREEFORM_RETIRED',
    readonly status: number,
    readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'AnimationApiError';
  }
}

export interface AnimationErrorResponse {
  message: string;
  status: number;
  retryAfterSeconds?: number;
}

function retryAfterSeconds(
  retryAfterMs: number | undefined,
  fallbackSeconds: number
) {
  if (typeof retryAfterMs === 'number' && retryAfterMs >= 0) {
    return Math.max(1, Math.min(Math.ceil(retryAfterMs / 1_000), 60));
  }
  return fallbackSeconds;
}

function retryAfterFromCause(error: unknown): number | undefined {
  if (error instanceof ChatProviderError && error.retryable) {
    return retryAfterSeconds(
      error.retryAfterMs,
      error.code === 'upstream_saturated' ? 5 : 3
    );
  }
  if (error && typeof error === 'object' && 'cause' in error) {
    return retryAfterFromCause((error as { cause?: unknown }).cause);
  }
  return undefined;
}

export function animationErrorResponse(error: unknown): AnimationErrorResponse {
  if (error instanceof AnimationApiError) {
    return {
      message: error.message,
      status: error.status,
      retryAfterSeconds:
        error.retryAfterSeconds ??
        (error.code === 'CAPACITY_LIMIT'
          ? 5
          : error.status === 503
            ? 15
            : undefined),
    };
  }
  if (error instanceof AnimationConflictError) {
    return { message: error.message, status: error.status };
  }
  // Another account's id reads as missing, never as a server fault.
  if (error instanceof Error && error.message === 'Animation not found') {
    return { message: 'Animation not found', status: 404 };
  }
  if (error instanceof ChatProviderError) {
    const messages: Record<typeof error.code, string> = {
      upstream_saturated:
        'The selected AI model is at capacity. Please retry shortly.',
      upstream_timeout: 'The AI model timed out. Please retry.',
      upstream_unavailable: 'The AI provider is temporarily unavailable.',
      model_unavailable: 'The selected AI model is not currently available.',
      upstream_auth: 'The AI provider configuration is invalid.',
      upstream_quota: 'The AI provider quota is exhausted.',
      upstream_invalid_request: 'The AI provider rejected the request shape.',
      output_truncated: 'The AI response reached its output limit.',
      malformed_stream: 'The AI provider returned a malformed stream.',
      invalid_response: 'The AI provider returned an invalid response.',
      empty_response: 'The AI provider returned an empty response.',
      stream_interrupted: 'The AI response was interrupted. Please retry.',
      unknown: 'The AI request failed.',
    };
    const saturated = error.code === 'upstream_saturated';
    return {
      message: messages[error.code],
      status: saturated ? 429 : 503,
      retryAfterSeconds: error.retryable
        ? retryAfterSeconds(error.retryAfterMs, saturated ? 5 : 3)
        : undefined,
    };
  }
  if (error && typeof error === 'object') {
    const failure = (
      error as {
        failure?: { message?: unknown; code?: unknown; retryable?: unknown };
      }
    ).failure;
    if (failure && typeof failure.message === 'string') {
      const code = failure.code;
      const saturated = code === 'UPSTREAM_SATURATED';
      const retryable = failure.retryable === true;
      return {
        message: failure.message,
        status: saturated ? 429 : 503,
        retryAfterSeconds: retryable
          ? (retryAfterFromCause(error) ?? (saturated ? 5 : 3))
          : undefined,
      };
    }
  }
  console.error('[animations] request failed', error);
  return {
    message: 'Animation service is temporarily unavailable',
    status: 500,
  };
}

export function animationErrorInit(
  failure: AnimationErrorResponse
): ResponseInit {
  return {
    status: failure.status,
    headers: failure.retryAfterSeconds
      ? { 'Retry-After': String(failure.retryAfterSeconds) }
      : undefined,
  };
}

export function parseSubject(value: unknown): AnimationSubject {
  if (typeof value === 'string' && subjects.has(value as AnimationSubject)) {
    return value as AnimationSubject;
  }
  return 'general';
}

export function parseModelChoice(value: unknown): AnimationModelChoice {
  if (value === undefined || value === null) return 'auto';
  if (
    typeof value === 'string' &&
    modelChoices.has(value as AnimationModelChoice)
  ) {
    return value as AnimationModelChoice;
  }
  throw new AnimationApiError('Invalid animation model', 'INVALID_MODEL', 400);
}

export interface ParsedAnimationProductionRequest {
  productionMode: AnimationProductionMode | undefined;
  simulationFamily?: 'ring_escape';
  simulationScenario?: AnimationSimulationScenarioConfig;
}

/**
 * Parse the public production-mode switch without accepting client-authored
 * solver parameters. Simulation requests receive the server-owned scenario;
 * arbitrary physics payloads never cross the API trust boundary.
 */
export function parseAnimationProductionRequest(
  body: Record<string, unknown>,
  options: { revision?: boolean } = {}
): ParsedAnimationProductionRequest {
  const rawMode = body.productionMode;
  let productionMode: AnimationProductionMode | undefined;
  if (rawMode === undefined) {
    productionMode = options.revision ? undefined : 'explainer';
  } else {
    const parsed = animationProductionModeSchema.safeParse(rawMode);
    if (!parsed.success) {
      throw new AnimationApiError(
        'Invalid animation production mode',
        'INVALID_PRODUCTION_MODE',
        400
      );
    }
    productionMode = parsed.data;
  }

  const simulationFamily = body.simulationFamily;
  const hasClientScenario =
    body.simulationScenario !== undefined ||
    body.scenario !== undefined ||
    body.solverConfig !== undefined ||
    body.simulationConfig !== undefined ||
    body.simulationParameters !== undefined ||
    body.physics !== undefined ||
    body.parameters !== undefined;
  if (hasClientScenario) {
    throw new AnimationApiError(
      'Client-authored simulation parameters are not supported',
      'INVALID_PRODUCTION_MODE',
      400
    );
  }

  if (productionMode !== 'simulation_short') {
    if (simulationFamily !== undefined) {
      throw new AnimationApiError(
        'Simulation family requires simulation_short mode',
        'INVALID_PRODUCTION_MODE',
        400
      );
    }
    return { productionMode };
  }

  if (
    (body.mode !== undefined && body.mode !== 'description') ||
    simulationFamily !== 'ring_escape'
  ) {
    throw new AnimationApiError(
      'simulation_short requires description mode and ring_escape family',
      'INVALID_PRODUCTION_MODE',
      400
    );
  }
  return {
    productionMode,
    simulationFamily: 'ring_escape',
    simulationScenario: createDefaultRingEscapeScenarioConfig(),
  };
}

function kieProvider(configs: ConfigMap) {
  if (!configs.kie_api_key) {
    throw new AnimationApiError(
      'AI provider is not configured',
      'MODEL_UNAVAILABLE',
      503
    );
  }
  return new KieChatProvider({
    apiKey: configs.kie_api_key,
    baseUrl: configs.kie_base_url || 'https://api.kie.ai',
    maxAttempts: 2,
    requestTimeoutMs: 290_000,
    overallTimeoutMs: 600_000,
  });
}

function backupProvider(configs: ConfigMap) {
  if (!backupRouteConfigured(configs)) {
    throw new AnimationApiError(
      'Backup AI provider is not configured',
      'MODEL_UNAVAILABLE',
      503
    );
  }
  return new OpenAICompatibleChatProvider({
    name: 'backup',
    apiKey: configs.animation_backup_api_key,
    baseUrl: configs.animation_backup_base_url,
    maxAttempts: 2,
    requestTimeoutMs: 105_000,
    overallTimeoutMs: 210_000,
  });
}

export interface AnimationProviderTargetPlan {
  provider: 'opencode' | 'kie' | 'backup';
  model: string;
  reasoningEffort?: ChatCompletionInput['reasoningEffort'];
}

/**
 * OpenCode's Claude Haiku 5.5 answered every probe in 1-5s while KIE went
 * through slowdowns and maintenance on the same day (2026-10-16). When its
 * key is configured it leads and KIE follows: two vendors, so one outage no
 * longer stops generation.
 */
export const OPENCODE_ANIMATION_MODEL = 'claude-haiku-5-5';

function opencodeProvider(configs: ConfigMap) {
  return new OpenCodeChatProvider({
    apiKey: configs.opencode_api_key,
    baseUrl: configs.opencode_base_url || undefined,
    maxAttempts: 3,
    requestTimeoutMs: 240_000,
    overallTimeoutMs: 300_000,
  });
}

function backupRouteConfigured(configs: ConfigMap) {
  return !!(
    configs.animation_backup_base_url &&
    configs.animation_backup_api_key &&
    configs.animation_backup_model
  );
}

/**
 * Provider order is part of the product reliability contract and must never
 * depend on key insertion order or a client-supplied model alias.
 *
 * 2026-10-14: KIE GPT-6.1 Sol is the only vendor. The DeepSeek and Kuaipao
 * legs were removed (no delivered video in 30 days; Kuaipao out of quota).
 * The optional admin-configured OpenAI-compatible route stays as the only
 * fallback: resilience infrastructure, not a product surface.
 */
export function animationProviderTargetPlan(
  configs: ConfigMap,
  primary: Pick<AnimationModelPolicy, 'provider' | 'model'>
): AnimationProviderTargetPlan[] {
  const targets: AnimationProviderTargetPlan[] = [];
  if (primary.provider === 'kie' && configs.opencode_api_key) {
    targets.push({
      provider: 'opencode',
      model: OPENCODE_ANIMATION_MODEL,
      reasoningEffort: getAnimationReasoningEffort(OPENCODE_ANIMATION_MODEL),
    });
  }
  if (primary.provider === 'kie' && configs.kie_api_key) {
    targets.push({
      provider: 'kie',
      model: primary.model,
      reasoningEffort: getAnimationReasoningEffort(primary.model),
    });
  }
  if (backupRouteConfigured(configs)) {
    targets.push({
      provider: 'backup',
      model: configs.animation_backup_model,
      reasoningEffort: 'high',
    });
  }
  return targets;
}

interface ProviderResolution {
  provider: ChatProvider;
  model: string;
}

const autoModelCircuitBreaker = new ChatModelCircuitBreaker();
// Default per-target cap. Planning overrides this per call through
// ChatCompletionInput.perTargetTimeoutMs: 300s for the large-output scene
// stage, 150s for the small stages, so one slow target can never consume the
// fallback's reserved share of a stage window (2026-08-04).
const ANIMATION_PROVIDER_TIMEOUT_MS = 150_000;

function policyOptions(
  tier: AnimationAccessTier,
  provider: AnimationModelOption['provider']
): AnimationModelOption[] {
  return animationModelPolicies
    .filter((policy) => policy.provider === provider && policy.publicCatalog)
    .map((policy) => ({
      provider: policy.provider,
      model: policy.model,
      isDefault: false,
      presetKey: policy.presetKey,
      requiredTier: policy.requiredTier,
      entitled: canUseAnimationModel(tier, policy),
    }));
}

function autoModelPolicies(tier: AnimationAccessTier): AnimationModelPolicy[] {
  const targets =
    tier === 'pro' ? PRO_AUTO_MODEL_TARGETS : FREE_AUTO_MODEL_TARGETS;
  return targets.flatMap((target) => {
    const policy = getAnimationModelPolicy(target.provider, target.model);
    return policy && canUseAnimationModel(tier, policy) ? [policy] : [];
  });
}

function policyKey(policy: Pick<AnimationModelOption, 'provider' | 'model'>) {
  return `${policy.provider}:${policy.model}`;
}

function policyAvailable(policy: AnimationModelPolicy, configs: ConfigMap) {
  return (
    policy.provider === 'kie' &&
    !!(configs.kie_api_key || configs.opencode_api_key)
  );
}

function resilientProvider(
  configs: ConfigMap,
  primary: AnimationModelPolicy
): ChatProvider {
  const specs = animationProviderTargetPlan(configs, primary);
  if (specs.length === 0) {
    throw new AnimationApiError(
      'Animation model is not currently available',
      'MODEL_UNAVAILABLE',
      503
    );
  }
  const providers = new Map<string, ChatProvider>();
  const targets = specs.map((spec) => {
    let provider = providers.get(spec.provider);
    if (!provider) {
      provider =
        spec.provider === 'backup'
          ? backupProvider(configs)
          : spec.provider === 'opencode'
            ? opencodeProvider(configs)
            : kieProvider(configs);
      providers.set(spec.provider, provider);
    }
    return {
      provider,
      model: spec.model,
      reasoningEffort: spec.reasoningEffort,
    };
  });
  // A single target is still wrapped: the failover provider is also the only
  // component that reports per-attempt telemetry (input.onAttempt), and a
  // single-provider deployment must not become an observability blind spot.
  return new ProviderFailoverChatProvider(
    targets,
    targets.length * ANIMATION_PROVIDER_TIMEOUT_MS,
    autoModelCircuitBreaker,
    ANIMATION_PROVIDER_TIMEOUT_MS
  );
}

/** Configured credits for one HD render (admin `animation_render_credits`). */
export function renderCreditCost(configs: ConfigMap): number {
  const configured = Number.parseInt(
    configs.animation_render_credits || '20',
    10
  );
  return Number.isSafeInteger(configured)
    ? Math.max(0, Math.min(configured, 1_000_000))
    : 20;
}

/**
 * Free previews left for this account (MONETIZATION.md §2, 2026-10-16):
 * every verified account gets `animation_free_previews` (default 3) renders
 * at 720p with a watermark. A free render is a render task that cost 0
 * credits; failed and canceled ones do not count.
 */
export async function freePreviewsRemaining(
  configs: ConfigMap,
  userId: string
): Promise<number> {
  const limit = Number.parseInt(configs.animation_free_previews ?? '3', 10);
  if (!Number.isSafeInteger(limit) || limit <= 0) return 0;
  const [account] = await db()
    .select({ verified: user.emailVerified })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  if (!account?.verified) return 0;
  const [row] = await db()
    .select({ used: count() })
    .from(aiTask)
    .where(
      and(
        eq(aiTask.userId, userId),
        eq(aiTask.mediaType, 'animation_render'),
        eq(aiTask.costCredits, 0),
        inArray(aiTask.status, ['pending', 'processing', 'success'])
      )
    );
  // Negative when concurrent renders overshot the allowance (see production).
  return limit - Number(row?.used || 0);
}

export interface RenderEntitlement {
  delivery: AnimationRenderDelivery;
  costCredits: number;
}

/**
 * Which deliverable this render is, and what it costs. With enough credits a
 * render is HD (the user paid; a watermark would punish them). Without, a
 * free preview if any are left. Otherwise 402, which the creator turns into
 * the upgrade prompt.
 */
export async function resolveRenderEntitlement(
  configs: ConfigMap,
  userId: string,
  requested?: AnimationRenderDelivery
): Promise<RenderEntitlement> {
  const cost = renderCreditCost(configs);
  const balance = cost > 0 ? await getBalance(userId) : 0;
  const canPay = cost === 0 || balance >= cost;
  if (requested !== 'preview' && canPay) {
    return { delivery: 'hd', costCredits: cost };
  }
  if (
    requested !== 'hd' &&
    (await freePreviewsRemaining(configs, userId)) > 0
  ) {
    return { delivery: 'preview', costCredits: 0 };
  }
  throw new AnimationApiError(
    requested === 'hd'
      ? 'Insufficient credits for an HD render'
      : 'No free previews left; add credits to render',
    'INSUFFICIENT_CREDITS',
    402
  );
}

/**
 * Free-form generation is retired (docs/VIDEO_TEMPLATES.md §7): it finished 9
 * videos and failed 301 times, while templates finished 40 and failed none.
 * The pipeline stays for experiments behind `animation_freeform_enabled`.
 */
export function requireFreeformEnabled(configs: ConfigMap): void {
  if (configs.animation_freeform_enabled === 'true') return;
  throw new AnimationApiError(
    'Free-form video generation is no longer available. Pick a video template instead.',
    'FREEFORM_RETIRED',
    410
  );
}

/**
 * Planning is the expensive step and it is free, so accounts without a paid
 * plan may start `animation_free_daily_creations` (default 3) new videos in
 * any 24 hours. Deleted conversations still count. Paid plans are not capped;
 * `0` turns the cap off.
 */
export async function enforceFreeDailyCreations(
  configs: ConfigMap,
  userId: string
): Promise<void> {
  const limit = Number.parseInt(
    configs.animation_free_daily_creations ?? '3',
    10
  );
  if (!Number.isSafeInteger(limit) || limit <= 0) return;
  if ((await getAnimationAccessTier(userId)) !== 'free') return;
  const [row] = await db()
    .select({ started: count() })
    .from(chat)
    .where(
      and(
        eq(chat.userId, userId),
        gte(chat.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000))
      )
    );
  if ((row?.started ?? 0) >= limit) {
    throw new AnimationApiError(
      `Daily limit reached: free accounts can start ${limit} new videos a day.`,
      'DAILY_LIMIT',
      429,
      60 * 60
    );
  }
}

export async function listAnimationModels(
  configs: ConfigMap,
  userId: string
): Promise<AnimationModelCatalog> {
  const viewerTier = await getAnimationAccessTier(userId);
  // The product catalog is the intersection of the reviewed model allowlist
  // and a configured credential. We deliberately do not expose every model
  // returned by the upstream `/models` endpoint.
  // The public "kie" entry is served by OpenCode first when configured.
  const discoveredOptions =
    configs.kie_api_key || configs.opencode_api_key
      ? policyOptions(viewerTier, 'kie')
      : [];
  const entitledTargets = new Set(
    discoveredOptions.filter((option) => option.entitled).map(policyKey)
  );
  const effectiveDefault = autoModelPolicies(viewerTier).find((policy) =>
    entitledTargets.has(policyKey(policy))
  );
  const options = discoveredOptions.map((option) => ({
    ...option,
    isDefault:
      option.provider === effectiveDefault?.provider &&
      option.model === effectiveDefault.model,
  }));
  const configuredRenderCredits = Number.parseInt(
    configs.animation_render_credits || '20',
    10
  );
  return {
    options,
    defaultProvider: effectiveDefault?.provider,
    defaultModel: effectiveDefault?.model,
    viewerTier,
    catalogStale: false,
    renderCredits: Number.isSafeInteger(configuredRenderCredits)
      ? Math.max(0, Math.min(configuredRenderCredits, 1_000_000))
      : 20,
    freePreviews: Math.max(0, await freePreviewsRemaining(configs, userId)),
  };
}

/**
 * Resolve and authorize in one operation so every animation AI entry point is
 * forced through the same server-side policy. Client badges are never trusted.
 */
export async function resolveChatProvider(
  configs: ConfigMap,
  userId: string,
  choice: AnimationModelChoice,
  requestedModel?: string
): Promise<ProviderResolution> {
  const tier = await getAnimationAccessTier(userId);
  // Historic rows may carry a retired selection (DeepSeek, Kuaipao, an older
  // KIE model). They migrate to the Auto target so approval and repair keep
  // working on the one vendor still in routing.
  const explicitPolicy =
    (choice as string) === 'kie' && requestedModel
      ? getAnimationModelPolicy('kie', requestedModel.trim())
      : undefined;
  const normalizedChoice = explicitPolicy?.publicCatalog ? 'kie' : 'auto';
  const decision = decideAnimationModelAccess({
    tier,
    choice: normalizedChoice,
    requestedModel: normalizedChoice === 'auto' ? undefined : requestedModel,
  });
  if (!decision.allowed) {
    const errors = {
      INVALID_MODEL: { message: 'Invalid animation model', status: 400 },
      MODEL_UNAVAILABLE: {
        message: 'Animation model is not available',
        status: 400,
      },
      PRO_REQUIRED: {
        message: 'Your current plan does not include this model',
        status: 403,
      },
    } as const;
    const error = errors[decision.reason];
    throw new AnimationApiError(error.message, decision.reason, error.status);
  }

  if (!decision.auto) {
    if (!policyAvailable(decision.policy, configs)) {
      throw new AnimationApiError(
        'Animation model is not currently available',
        'MODEL_UNAVAILABLE',
        503
      );
    }
    return {
      provider: resilientProvider(configs, decision.policy),
      model: decision.policy.model,
    };
  }

  const policies = autoModelPolicies(tier)
    .filter((policy) => policyAvailable(policy, configs))
    .slice(0, 3);
  if (policies.length === 0) {
    throw new AnimationApiError(
      'Animation model is not currently available',
      'MODEL_UNAVAILABLE',
      503
    );
  }
  return {
    provider: resilientProvider(configs, policies[0]),
    model: policies[0].model,
  };
}

interface AnimationCapacityState {
  activeUsers: Set<string>;
}

declare global {
  var __animationCapacityState: AnimationCapacityState | undefined;
}

const MAX_CONCURRENT_ANIMATION_GENERATIONS = 4;
const ANIMATION_CAPACITY_LEASE_MS = 6 * 60_000;
const ANIMATION_CAPACITY_SLOT_IDS = Array.from(
  { length: MAX_CONCURRENT_ANIMATION_GENERATIONS },
  (_, index) => `animation-${index}`
);

export interface AnimationCapacityLeaseBackend {
  acquire(userId: string, ownerToken?: string): Promise<string | null>;
  release(token: string): Promise<void>;
}

let capacitySlotsReady: Promise<void> | undefined;

async function ensureAnimationCapacitySlots() {
  if (!capacitySlotsReady) {
    capacitySlotsReady = (async () => {
      for (const slotId of ANIMATION_CAPACITY_SLOT_IDS) {
        try {
          await db()
            .insert(animationGenerationLease)
            .values({ slotId, updatedAt: new Date() });
        } catch (error) {
          // Cross-dialect "insert if absent" syntax differs. Verify that the
          // expected duplicate row exists; otherwise this is a real schema or
          // database failure and generation must fail closed.
          const [existing] = await db()
            .select({ slotId: animationGenerationLease.slotId })
            .from(animationGenerationLease)
            .where(eq(animationGenerationLease.slotId, slotId))
            .limit(1);
          if (!existing) throw error;
        }
      }
    })().catch((error) => {
      capacitySlotsReady = undefined;
      throw error;
    });
  }
  return capacitySlotsReady;
}

export const databaseAnimationCapacityLease: AnimationCapacityLeaseBackend = {
  async acquire(userId, ownerToken) {
    await ensureAnimationCapacitySlots();
    const now = new Date();
    await db()
      .update(animationGenerationLease)
      .set({ leaseToken: null, userId: null, expiresAt: null })
      .where(lte(animationGenerationLease.expiresAt, now));

    const [existingUserLease] = await db()
      .select({
        slotId: animationGenerationLease.slotId,
        leaseToken: animationGenerationLease.leaseToken,
      })
      .from(animationGenerationLease)
      .where(eq(animationGenerationLease.userId, userId))
      .limit(1);
    if (existingUserLease) {
      if (!ownerToken || existingUserLease.leaseToken !== ownerToken) {
        return null;
      }
      await db()
        .update(animationGenerationLease)
        .set({
          expiresAt: new Date(now.getTime() + ANIMATION_CAPACITY_LEASE_MS),
        })
        .where(
          and(
            eq(animationGenerationLease.slotId, existingUserLease.slotId),
            eq(animationGenerationLease.leaseToken, ownerToken)
          )
        );
      return ownerToken;
    }

    const token = ownerToken || getUuid();
    const expiresAt = new Date(now.getTime() + ANIMATION_CAPACITY_LEASE_MS);
    for (const slotId of ANIMATION_CAPACITY_SLOT_IDS) {
      try {
        await db()
          .update(animationGenerationLease)
          .set({ leaseToken: token, userId, expiresAt })
          .where(
            and(
              eq(animationGenerationLease.slotId, slotId),
              or(
                isNull(animationGenerationLease.leaseToken),
                lte(animationGenerationLease.expiresAt, now)
              )
            )
          );
      } catch {
        // Most commonly the nullable unique user_id constraint won a race in
        // another instance. The token read below decides whether we acquired.
      }
      const [claimed] = await db()
        .select({ leaseToken: animationGenerationLease.leaseToken })
        .from(animationGenerationLease)
        .where(
          and(
            eq(animationGenerationLease.slotId, slotId),
            eq(animationGenerationLease.leaseToken, token)
          )
        )
        .limit(1);
      if (claimed) return token;
    }
    return null;
  },

  async release(token) {
    await db()
      .update(animationGenerationLease)
      .set({ leaseToken: null, userId: null, expiresAt: null })
      .where(eq(animationGenerationLease.leaseToken, token));
  },
};

function animationCapacityState(): AnimationCapacityState {
  if (!globalThis.__animationCapacityState) {
    globalThis.__animationCapacityState = { activeUsers: new Set() };
  }
  return globalThis.__animationCapacityState;
}

/**
 * Apply backpressure before consuming an upstream model slot. Database state
 * claims in the animation service separately protect a single animation from
 * races. The database lease enforces four slots and one slot per user across
 * server processes/Worker isolates; the local Set avoids needless DB races.
 */
export async function withAnimationGenerationCapacity<T>(
  userId: string,
  task: () => Promise<T>,
  leaseBackend: AnimationCapacityLeaseBackend = databaseAnimationCapacityLease,
  ownerToken?: string
): Promise<T> {
  const state = animationCapacityState();
  if (
    !ownerToken &&
    (state.activeUsers.has(userId) ||
      state.activeUsers.size >= MAX_CONCURRENT_ANIMATION_GENERATIONS)
  ) {
    throw new AnimationApiError(
      'Animation generation is busy. Please retry shortly.',
      'CAPACITY_LIMIT',
      429
    );
  }
  // Workflow calls carry a durable owner token. Let the database lease decide
  // whether that owner may resume after a Worker cancellation: an in-memory
  // Set can retain a stale user when the runtime terminates before `finally`.
  // Requests without a durable token still use the fast local guard.
  if (!ownerToken) state.activeUsers.add(userId);
  let leaseToken: string | null = null;
  try {
    leaseToken = await leaseBackend.acquire(userId, ownerToken);
    if (!leaseToken) {
      throw new AnimationApiError(
        'Animation generation is busy. Please retry shortly.',
        'CAPACITY_LIMIT',
        429,
        5
      );
    }
    return await task();
  } finally {
    if (leaseToken) {
      try {
        await leaseBackend.release(leaseToken);
      } catch (error) {
        console.error('[animation-capacity] lease release failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    if (!ownerToken) state.activeUsers.delete(userId);
  }
}

export function resolveRenderer(configs: ConfigMap) {
  const url = configs.animation_renderer_url?.trim();
  const token = configs.animation_renderer_token?.trim();
  if (!url && !token) return undefined;
  if (!url || !token) {
    throw new Error('Animation renderer configuration is incomplete');
  }
  return new HttpAnimationRenderer({ baseUrl: url, token });
}

export function resolveAnimationOrchestrator(configs: ConfigMap) {
  const url = configs.animation_orchestrator_url?.trim();
  const token = configs.animation_orchestrator_token?.trim();
  if (!url && !token) return undefined;
  if (!url || !token) {
    throw new Error('Animation orchestrator configuration is incomplete');
  }
  return new HttpAnimationOrchestrator({ baseUrl: url, token });
}

export function callbackUrl(request: Request, appUrl: string, id: string) {
  const origin = appUrl?.trim()
    ? new URL(appUrl).origin
    : new URL(request.url).origin;
  return `${origin}/api/animations/${encodeURIComponent(id)}/render-callback`;
}

export function qualityGateUrl(request: Request, appUrl: string, id: string) {
  const origin = appUrl?.trim()
    ? new URL(appUrl).origin
    : new URL(request.url).origin;
  return `${origin}/api/animations/${encodeURIComponent(id)}/quality-gate`;
}

export function hasBearerToken(request: Request, expected: string): boolean {
  const value = request.headers.get('authorization') || '';
  const actual = value.startsWith('Bearer ') ? value.slice(7) : '';
  const left = new TextEncoder().encode(actual);
  const right = new TextEncoder().encode(expected);
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] || 0) ^ (right[index] || 0);
  }
  return difference === 0 && right.length > 0;
}
