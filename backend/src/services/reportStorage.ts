import fs from "node:fs/promises";
import path from "node:path";

export type ReportStorageStatus = "LOCAL_FALLBACK" | "AWS_S3_CONFIGURED";

export class ReportStorage {
  readonly status: ReportStorageStatus;
  private s3Client: any | null = null;
  private readonly bucket: string | null;
  private readonly region: string | null;

  constructor() {
    const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION;
    const bucket = process.env.AWS_S3_REPORT_BUCKET;
    this.bucket = bucket || null;
    this.region = region || null;

    if (bucket && region) {
      this.status = "AWS_S3_CONFIGURED";
      import("@aws-sdk/client-s3").then(({ S3Client }) => {
        this.s3Client = new S3Client({ region });
      }).catch((error) => {
        console.warn("[reports] S3 adapter failed to load; using local storage.", error instanceof Error ? error.message : String(error));
      });
    } else {
      this.status = "LOCAL_FALLBACK";
    }
  }

  async store(fileName: string, content: Buffer): Promise<{ storage: ReportStorageStatus; location: string }> {
    if (this.status === "AWS_S3_CONFIGURED" && this.bucket) {
      try {
        const { PutObjectCommand } = await import("@aws-sdk/client-s3");
        const client = this.s3Client || new (await import("@aws-sdk/client-s3")).S3Client({ region: this.region || "us-east-1" });
        const key = `passageworks-reports/${new Date().toISOString().slice(0, 10)}/${fileName}`;
        await client.send(new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: content,
          ContentType: "application/pdf",
        }));
        return { storage: "AWS_S3_CONFIGURED", location: `s3://${this.bucket}/${key}` };
      } catch (error) {
        console.warn("[reports] S3 upload failed; retaining local PDF copy.", error instanceof Error ? error.message : String(error));
      }
    }

    const directory = path.resolve(process.cwd(), "storage", "reports");
    await fs.mkdir(directory, { recursive: true });
    const localPath = path.join(directory, fileName);
    await fs.writeFile(localPath, content);
    return { storage: "LOCAL_FALLBACK", location: localPath };
  }
}
