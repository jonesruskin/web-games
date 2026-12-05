export type { AdOutcome, AdRequestHooks, AdType, InviteParams, Platform, PlatformSettings, PlatformUser, RoomInfo } from "./platform";
export { CrazyGamesPlatform } from "./crazygames";
export { MockPlatform, type MockCall, type MockPlatformOptions } from "./mock";
export { createPlatform, isLocalHost, loadCrazyGamesSdk, type CreatePlatformOptions } from "./create";
export { AdsManager, type AdRefusal, type AdsManagerOptions } from "./ads";
export {
  SaveManager,
  type AutosaveOptions,
  type EventSource,
  type LoadResult,
  type SaveManagerOptions,
} from "./save";
export { MemoryStorage, browserStorage, type KeyValueStorage } from "./storage";
export {
  createTranslator,
  loadLocale,
  resolveLocale,
  type LoadLocaleOptions,
  type LoadedLocale,
  type LocaleLoader,
  type LocaleStrings,
  type Translate,
  type TranslateParams,
} from "./locale";
export * from "./sdk-types";
