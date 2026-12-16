export const unavailable = () => null;
export default unavailable;
export const StartupPrompts = unavailable;
export const UpdateStartupPopup = unavailable;
export const SoftwareUpdatesCard = unavailable;
export const useFeedback = unavailable;
export const getExternalHref = unavailable;
export const toSafeExternalUrl = unavailable;
export const openExternal = async () => undefined;
export const trackPdfUploaded = unavailable;
export const trackEditorOperation = unavailable;
export const firePixel = unavailable;
export const ONEDRIVE_REDIRECT_PATH = "";
export const CONNECTED_ACCOUNTS_SETTINGS_PATH = "";
export const useCloudFilePickers = () => [];
export const hasUnsavedCloudChanges = () => false;
export const useOneDriveSave = () => ({
  available: false,
  target: null,
  saving: null,
  canSaveToFolder: false,
});
export const fetchToolRecommendations = async () => null;
export const fetchToolWorkflows = async () => null;
export const recordToolUsage = unavailable;
export const useBaseUrl = () => window.location.origin;
