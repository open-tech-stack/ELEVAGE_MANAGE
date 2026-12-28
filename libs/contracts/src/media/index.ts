export const MediaKind = { Image: 'IMAGE', Document: 'DOCUMENT', Video: 'VIDEO' } as const;
export type MediaKind = (typeof MediaKind)[keyof typeof MediaKind];

/** À quoi sert le fichier. Les fichiers de la plateforme (GUIDE, PARTNER, ANNOUNCEMENT) sont publiés par Open Numeric, sans ferme. */
export const MediaPurpose = {
  TaskProof: 'TASK_PROOF', Incident: 'INCIDENT', Batch: 'BATCH', Document: 'DOCUMENT', Guide: 'GUIDE', Partner: 'PARTNER', Announcement: 'ANNOUNCEMENT', Other: 'OTHER',
} as const;
export type MediaPurpose = (typeof MediaPurpose)[keyof typeof MediaPurpose];
export const PLATFORM_PURPOSES: readonly string[] = [MediaPurpose.Guide, MediaPurpose.Partner, MediaPurpose.Announcement];

export const MediaEvents = { Uploaded: 'media.file.uploaded', Deleted: 'media.file.deleted' } as const;
