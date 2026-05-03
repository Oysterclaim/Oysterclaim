import { resetBrowseScreenDataCache } from "./browseScreenData";
import { resetClaimsScreenDataCache } from "./claimsScreenData";
import { invalidateLocalClaimsStore, refreshLocalClaimsStore } from "./localClaimsStore";

export function invalidateProfileDerivedScreenCaches(): void {
  resetClaimsScreenDataCache();
  resetBrowseScreenDataCache();
  invalidateLocalClaimsStore();
  void refreshLocalClaimsStore({ force: true });
}
