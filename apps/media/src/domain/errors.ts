import { FarmsErrorCode, MediaErrorCode } from '@elevage/contracts';
import { DomainError, ForbiddenError } from '@elevage/common';

export class FileNotFoundError extends DomainError { constructor() { super(MediaErrorCode.FileNotFound, 'Fichier introuvable', 404); } }
export class FileMissingError extends DomainError { constructor() { super(MediaErrorCode.FileMissing, 'Aucun fichier reçu : envoyez-le dans le champ « file »', 400); } }
export class TypeNotAllowedError extends DomainError { constructor() { super(MediaErrorCode.TypeNotAllowed, 'Type de fichier refusé : images (JPEG, PNG, WebP, GIF, HEIC), PDF, Word, Excel, PowerPoint, texte, CSV et vidéos (MP4, MOV, WebM) seulement', 415); } }
export class FileTooLargeError extends DomainError { constructor(maxMb: number) { super(MediaErrorCode.TooLarge, `Fichier trop lourd : ${maxMb} Mo maximum pour ce type`, 413); } }
export class MediaNotAllowedError extends ForbiddenError { constructor(message = 'Action non autorisée sur ce fichier') { super(message, MediaErrorCode.NotAllowed); } }
export class StorageUnavailableError extends DomainError { constructor() { super(MediaErrorCode.StorageUnavailable, 'Le stockage des fichiers est momentanément indisponible', 503); } }
export class FarmNotFoundError extends DomainError { constructor() { super(FarmsErrorCode.FarmNotFound, 'Ferme introuvable', 404); } }
export class SubscriptionLockedError extends ForbiddenError { constructor(state: string) { super('Abonnement non actif : consultation seulement', FarmsErrorCode.SubscriptionLocked, { state }); } }
