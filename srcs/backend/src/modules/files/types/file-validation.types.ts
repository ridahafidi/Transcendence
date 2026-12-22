import type {
    SupportedExtension,
    SupportedMIMEType,
} from '@repo/contracts';

export interface InputFileValidation {
    originalFileName: string;
    MIMEType: string;
    FileBuffer: Buffer;
    FileSize: number;
}

export interface OutputFileValidation {
    extension: SupportedExtension;
    MIMEType: SupportedMIMEType;
    isPreviewable: boolean;
}
