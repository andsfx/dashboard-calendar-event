// ─── Domain API barrel re-exports ─────────────────────────────────
// All implementations moved to src/utils/api/ (eventsApi, draftsApi, albumsApi, surveysApi).
// This file re-exports for backward compatibility.

export {
  fetchEvents,
  fetchAdminEvents,
  fetchThemesAndHolidays,
  fetchEventById,
  createEvent,
  updateEvent,
  setEventVisibility,
  deleteEvent,
  batchCreateEvents,
  deleteRecurringSeries,
  createAnnualTheme,
  updateAnnualTheme,
  deleteAnnualTheme,
  fetchAnnualThemesPublic,
  fetchSiteSettings,
  updateSiteSettings,
  fetchDraftEvents,
} from './api/eventsApi';

export {
  createDraftEvent,
  updateDraftEvent,
  deleteDraftEvent,
  publishDraftEvent,
  restoreDraftEvent,
} from './api/draftsApi';

export {
  fetchEventPhotos,
  fetchEventGallery,
  deleteEventPhoto,
  createEventPhotoRecord,
  linkAlbumToEvent,
  updateEventPhotoOrder,
  fetchAlbums,
  fetchAlbumBySlug,
  createAlbum,
  deleteAlbum,
  setAlbumCover,
  uploadToR2,
  deleteFromR2,
  uploadAlbumPhoto,
  deleteAlbumPhoto,
} from './api/albumsApi';

export {
  fetchEventAreas,
  fetchAllEventAreas,
  createEventArea,
  updateEventArea,
  deleteEventArea,
  fetchAreaPhotos,
  uploadAreaPhoto,
  deleteAreaPhoto,
  updateAreaPhotoOrder,
  fetchLocationMapping,
  applyLocationMapping,
  type LocationMappingRow,
} from './api/albumsApi';

export {
  fetchCommunityRegistrations,
  updateRegistrationStatus,
  submitCommunityRegistration,
  uploadRegistrationAttachment,
  type RegistrationProposalUpload,
  fetchGeneratedLetters,
  createGeneratedLetter,
  updateGeneratedLetter,
  deleteGeneratedLetter,
  fetchTenantSurveys,
  fetchPublicTenantSurveyResults,
  fetchTenantSurveyById,
  checkTenantSurveyDuplicate,
  createTenantSurvey,
  updateTenantSurvey,
  submitTenantSurvey,
  reviewTenantSurvey,
  reopenTenantSurvey,
  deleteTenantSurvey,
  fetchTenantSurveyAnalytics,
  fetchTenantSurveyEventAnalytics,
  fetchTenantSurveyMonthlyTrend,
  fetchPublicTenantSurveyMonthlyTrend,
  fetchPublicTenantSurveyEvent,
  fetchPublicTenantSurveyEvents,
  fetchTenantDetail,
  fetchActiveTenants,
  fetchTenantRoster,
  fetchPublicTenantRoster,
  fetchPublicTenantDirectory,
  fetchPublicCommunityDirectory,
  checkPublicTenantSurveyDuplicate,
  submitPublicTenantSurvey,
  fetchSurveyStatus,
  isSurveyPromoted,
  type SurveyStatus,
} from './api/surveysApi';

export {
  fetchNewsArticles,
  fetchNewsArticleBySlug,
  fetchAllNewsArticles,
  createNewsArticle,
  updateNewsArticle,
  deleteNewsArticle,
} from './api/newsApi';

export {
  fetchSponsorEventsWithProposals,
  submitSponsorLead,
  fetchAllSponsorLeads,
  updateSponsorLeadStatus,
  deleteSponsorLead,
  setEventProposal,
  deleteEventProposal,
} from './api/sponsorshipApi';

export {
  fetchPublicExhibitions,
  fetchPublicExhibition,
  submitExhibitionLead,
  fetchExhibitions,
  fetchExhibitionActivations,
  createExhibition,
  updateExhibition,
  deleteExhibition,
  fetchExhibitionLeads,
  updateExhibitionLead,
  publishCollaborationToEvent,
  fetchExhibitionSlots,
  createExhibitionSlot,
  updateExhibitionSlot,
  deleteExhibitionSlot,
  generateExhibitionSlots,
  linkExhibitionActivation,
  unlinkExhibitionActivation,
  type AdminExhibition,
  type CollaborationReviewPatch,
  type ExhibitionSlotInput,
  type PublicExhibitionDetail,
} from './api/exhibitionsApi';

export {
  fetchTenantEventProposals,
  submitTenantEventProposal,
  uploadTenantProposalAttachment,
  updateTenantEventProposal,
  deleteTenantEventProposal,
} from './api/tenantEventProposalsApi';

export {
  fetchTenantParticipationEvents,
  fetchEventTenantParticipations,
  submitTenantParticipation,
  fetchTenantParticipationStatus,
  fetchTenantParticipations,
  updateTenantParticipation,
  deleteTenantParticipation,
  fetchTenantParticipationOptions,
  fetchAllTenantParticipationOptions,
  createTenantParticipationOption,
  updateTenantParticipationOption,
  deleteTenantParticipationOption,
  tenantParticipationOptionLabel,
  TENANT_PARTICIPATION_FALLBACK_OPTIONS,
  type TenantParticipationPatch,
} from './api/tenantParticipationsApi';

export type {
  PublicTenantSurveyEventInfo,
  TenantDropdownOption,
  TenantRosterItem,
  PublicTenantSurveySubmission,
} from './api/surveysApi';

export { fetchInsightNarrative, type InsightNarrativeResult } from './api/insightsApi';