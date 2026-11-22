import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import sharp from 'sharp';
import { FetchHttpHandler } from '@smithy/fetch-http-handler';
import { HttpError } from './account.ts';
import type { Config } from './account.ts';

export const bucket = 'clock-photos';

export function storage(config: Config) {
  const { s3Endpoint, s3Region, s3Key, s3Secret } = config;
  if (!s3Endpoint || !s3Region || !s3Key || !s3Secret) throw new HttpError(503, 'Photo storage is unavailable.');
  return new S3Client({ endpoint: s3Endpoint, region: s3Region, forcePathStyle: true, requestHandler: new FetchHttpHandler({ requestTimeout: 12_000 }),
    credentials: { accessKeyId: s3Key, secretAccessKey: s3Secret },
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' });
}

export async function imageBytes(data: unknown) {
  if (typeof data !== 'string' || data.length > 3_500_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new HttpError(400, 'Choose a JPEG, PNG, or WebP image up to 2.5 MB.');
  }
  try {
    const image = sharp(Buffer.from(data, 'base64'), { limitInputPixels: 32_000_000 });
    const format = (await image.metadata()).format;
    if (!format || !['jpeg', 'png', 'webp'].includes(format)) throw new Error('Invalid format');
    return await image.rotate().resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 83 }).toBuffer();
  } catch {
    throw new HttpError(400, 'Choose a valid JPEG, PNG, or WebP image.');
  }
}

export function writePhoto(client: S3Client, key: string, bytes: Buffer) {
  return client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes, ContentType: 'image/jpeg',
    CacheControl: 'private, max-age=86400' }));
}

export function removePhoto(client: S3Client, key: string) {
  return client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export function photoUrl(client: S3Client, key: string) {
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 3600 });
}
