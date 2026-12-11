import { MAX_UPLOAD_BYTES } from "@cwyd/shared";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { buildTestApp, TEST_ACCESS_TOKEN } from "../../testing/build-test-app.js";

const app = buildTestApp();
const AUTHORIZATION = `Bearer ${TEST_ACCESS_TOKEN}`;

describe("documents routes", () => {
  it("requires sign-in to upload", async () => {
    const response = await request(app)
      .post("/documents")
      .attach("file", Buffer.from("x"), "a.txt");
    expect(response.status).toBe(401);
  });

  it("asks for a file when none is attached", async () => {
    const response = await request(app).post("/documents").set("Authorization", AUTHORIZATION);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("FILE_REQUIRED");
  });

  it("rejects an empty file before touching the database", async () => {
    const response = await request(app)
      .post("/documents")
      .set("Authorization", AUTHORIZATION)
      .attach("file", Buffer.alloc(0), "empty.txt");
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("EMPTY_FILE");
  });

  it("rejects a file over the size limit with 413", async () => {
    const response = await request(app)
      .post("/documents")
      .set("Authorization", AUTHORIZATION)
      .attach("file", Buffer.alloc(MAX_UPLOAD_BYTES + 1, "a"), "big.txt");
    expect(response.status).toBe(413);
    expect(response.body.code).toBe("FILE_TOO_LARGE");
  });

  it("rejects an unsupported file type", async () => {
    const response = await request(app)
      .post("/documents")
      .set("Authorization", AUTHORIZATION)
      .attach("file", Buffer.from([0x00, 0x01, 0x02, 0x00]), "data.bin");
    expect(response.status).toBe(415);
    expect(response.body.code).toBe("UNSUPPORTED_FILE_TYPE");
  });

  it("answers 404, not 400, for a document id that can't exist", async () => {
    const response = await request(app)
      .get("/documents/not-a-uuid")
      .set("Authorization", AUTHORIZATION);
    expect(response.status).toBe(404);
    expect(response.body.code).toBe("DOCUMENT_NOT_FOUND");
  });
});
