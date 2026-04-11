export type ClaimPdfRegistryEntry = {
  claimId: string;
  pdfUrls: string[];
  webFormUrl?: string;
  requiresNoticeId?: boolean;
  filingPath?: "web_only" | "web_or_pdf" | "pdf_only";
  note?: string;
  verifiedAt: string;
};

const CLAIM_PDF_REGISTRY: Record<string, ClaimPdfRegistryEntry> = {
  "doordash-california-driver-restitution-3f4c2c91": {
    claimId: "doordash-california-driver-restitution-3f4c2c91",
    pdfUrls: ["https://cw.simpluris.com/docs/public/downloads/DSC2/CLAIM_FORM"],
    webFormUrl: "https://doordashrestitutioneligibledrivers.com/form/claim/",
    requiresNoticeId: true,
    filingPath: "web_or_pdf",
    verifiedAt: "2026-02-24",
  },
  "michael-kors-outlet-pricing-1178b6ae": {
    claimId: "michael-kors-outlet-pricing-1178b6ae",
    pdfUrls: ["https://cw.simpluris.com/docs/public/downloads/MMC3/CLAIM_FORM"],
    webFormUrl: "https://www.michaelkorsoutletsettlement2026.com/form/claim/",
    requiresNoticeId: false,
    filingPath: "web_or_pdf",
    verifiedAt: "2026-02-24",
  },
  "panda-express-data-breach-b0f10a74": {
    claimId: "panda-express-data-breach-b0f10a74",
    pdfUrls: ["https://prgbreachsettlement.com/media/fb5bls4q/claim-form.pdf"],
    webFormUrl: "https://prgbreachsettlement.com/file-a-claim/",
    requiresNoticeId: true,
    filingPath: "web_or_pdf",
    verifiedAt: "2026-02-24",
  },
  "ford-powershift-transmissions-e5c5052b": {
    claimId: "ford-powershift-transmissions-e5c5052b",
    pdfUrls: [
      "https://www.fordtransmissionsettlement.com/media/1113546/v7_fvs_softwareclaim_072222_final.pdf",
      "https://www.fordtransmissionsettlement.com/media/1113549/v3_fvs_additionalsoftwareclaim_072222_final.pdf",
      "https://www.fordtransmissionsettlement.com/media/1113552/v7_fvs_subsequentsoftwareclaim_072222_final.pdf",
      "https://www.fordtransmissionsettlement.com/media/1113555/v6_fvs_hardwareclaim_072222_final.pdf",
      "https://www.fordtransmissionsettlement.com/media/1113558/v3_fvs_additionalhardwareclaim_072222_final.pdf",
      "https://www.fordtransmissionsettlement.com/media/1113561/v7_fvs_subsequenthardwareclaim_071322_mail_final.pdf",
      "https://www.fordtransmissionsettlement.com/media/1113564/v5_fvs_clutchclaim_072222_final.pdf",
      "https://www.fordtransmissionsettlement.com/media/2704471/v4_fvs_custnotseenbyfordclaim_072222_final-web.pdf",
    ],
    webFormUrl: "https://fordtransmissionsettlement.com/submit-a-claim.aspx",
    requiresNoticeId: true,
    filingPath: "web_or_pdf",
    note: "Ford publishes multiple official PDF forms by benefit type (software, hardware, clutch, dealer turn-away).",
    verifiedAt: "2026-02-25",
  },
  "wells-fargo-free-trial-billing-fc314139": {
    claimId: "wells-fargo-free-trial-billing-fc314139",
    pdfUrls: [
      "https://freetrialrecurringbillingsettlement-filedownload.epiqnotice.com/Document?docId=8e63ac95-6eff-4195-9be6-b9a2016d2a98",
    ],
    webFormUrl: "https://freetrialrecurringbillingsettlement.com/Login",
    requiresNoticeId: true,
    filingPath: "web_or_pdf",
    note: "Wells Fargo Free Trial settlement Documents page links this official PDF claim form.",
    verifiedAt: "2026-02-25",
  },
  "balance-of-nature-supplements-7df3b2e6": {
    claimId: "balance-of-nature-supplements-7df3b2e6",
    pdfUrls: [
      "https://supplements-settlement.com/assets/uploads/evig_settlement_final_claim_form_251110_1764616318.pdf",
    ],
    webFormUrl: "https://www.supplements-settlement.com/claim",
    requiresNoticeId: false,
    filingPath: "web_or_pdf",
    note: "Balance of Nature publishes a direct PDF claim form under its official settlement assets.",
    verifiedAt: "2026-02-25",
  },
  "kaiser-data-privacy-727ecb28": {
    claimId: "kaiser-data-privacy-727ecb28",
    pdfUrls: [
      "https://media.kaiserprivacysettlement.com/wp-content/uploads/2025/12/30091404/Kaiser_Claim_Form.pdf",
    ],
    webFormUrl: "https://kaiserprivacysettlement.com/online-claim-form/",
    requiresNoticeId: true,
    filingPath: "web_or_pdf",
    note: "Kaiser Privacy supports online filing and has an official PDF claim form.",
    verifiedAt: "2026-02-24",
  },
  "kaiser-permanente-out-of-network-claims-cdfa1229": {
    claimId: "kaiser-permanente-out-of-network-claims-cdfa1229",
    pdfUrls: [],
    webFormUrl: "https://www.outofnetworkhealthclaims.com/submit-claim",
    requiresNoticeId: false,
    filingPath: "web_only",
    note: "Kaiser Out-of-Network currently appears to use web filing; no verified public PDF claim form.",
    verifiedAt: "2026-02-24",
  },
  "tinder-age-discrimination-california-9ad65f2b": {
    claimId: "tinder-age-discrimination-california-9ad65f2b",
    pdfUrls: ["https://www.tindersettlement.com/Content/Documents/Claim%20Form.pdf"],
    webFormUrl: "https://veritaconnect.com/tindercalclassaction/Claimant/VerificationForm",
    requiresNoticeId: true,
    filingPath: "web_or_pdf",
    verifiedAt: "2026-02-24",
  },
};

export function getClaimPdfRegistryEntry(claimId: string | null | undefined): ClaimPdfRegistryEntry | null {
  const normalized = String(claimId || "").trim();
  if (!normalized) return null;
  return CLAIM_PDF_REGISTRY[normalized] ?? null;
}
