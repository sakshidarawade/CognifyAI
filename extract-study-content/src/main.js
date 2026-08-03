import pdfParse from "pdf-parse";
import mammoth from "mammoth";

import {
  Client,
  Databases,
  Storage,
} from "node-appwrite";

export default async ({
  req,
  res,
  log,
  error,
}) => {
  try {
    log("Function started");

    const client = new Client()
      .setEndpoint(
        process.env.APPWRITE_ENDPOINT
      )
      .setProject(
        process.env.APPWRITE_PROJECT_ID
      )
      .setKey(
        process.env.APPWRITE_API_KEY
      );

    const databases =
      new Databases(client);

    const storage =
      new Storage(client);

    // =============================
    // Read payload safely
    // =============================

    let rawPayload =
      req.body ||
      req.bodyRaw ||
      req.bodyText ||
      "{}";

    log(
      `Raw Payload: ${JSON.stringify(
        rawPayload
      )}`
    );

    const payload =
      typeof rawPayload ===
      "string"
        ? JSON.parse(
            rawPayload
          )
        : rawPayload;

    const documentId =
      payload.documentId;

    const collectionId =
      payload.collectionId;

    log(
      `Document ID: ${documentId}`
    );

    log(
      `Collection ID: ${collectionId}`
    );

    if (
      !documentId ||
      !collectionId
    ) {
      return res.json({
        success: false,
        message:
          "Document ID or Collection ID missing",
        payload,
      });
    }

    // =============================
    // Get Document
    // =============================

    const material =
      await databases.getDocument(
        process.env.DATABASE_ID,
        collectionId,
        documentId
      );

    log(
      `Processing ${material.fileName}`
    );

    // =============================
    // Get File Metadata
    // =============================

    const file =
      await storage.getFile(
        process.env.BUCKET_ID,
        material.fileId
      );

    const mimeType =
      file.mimeType;

    log(
      `Mime Type: ${mimeType}`
    );

    let extractedText =
      "";

    let status =
      "processed";

    // =============================
    // TXT
    // =============================

    if (
      mimeType ===
      "text/plain"
    ) {
      log(
        "TXT extraction started"
      );

      const arrayBuffer =
        await storage.getFileDownload(
          process.env.BUCKET_ID,
          material.fileId
        );

      const buffer =
        Buffer.from(
          arrayBuffer
        );

      extractedText =
        buffer.toString(
          "utf8"
        );

      log(
        `TXT extracted ${extractedText.length} chars`
      );
    }

    // =============================
    // PDF
    // =============================

    else if (
      mimeType ===
      "application/pdf"
    ) {
      log(
        "PDF extraction started"
      );

      const arrayBuffer =
        await storage.getFileDownload(
          process.env.BUCKET_ID,
          material.fileId
        );

      const buffer =
        Buffer.from(
          arrayBuffer
        );

      const pdfData =
        await pdfParse(
          buffer
        );

      extractedText =
        pdfData.text || "";

      log(
        `PDF extracted ${extractedText.length} chars`
      );
    }

    // =============================
    // DOCX
    // =============================

    else if (
      mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      log(
        "DOCX extraction started"
      );

      const arrayBuffer =
        await storage.getFileDownload(
          process.env.BUCKET_ID,
          material.fileId
        );

      const buffer =
        Buffer.from(
          arrayBuffer
        );

      const result =
        await mammoth.extractRawText(
          {
            buffer,
          }
        );

      extractedText =
        result.value ||
        "";

      log(
        `DOCX extracted ${extractedText.length} chars`
      );
    }

    // =============================
    // DOC
    // =============================

    else if (
      mimeType ===
      "application/msword"
    ) {
      status =
        "unsupported";

      extractedText =
        "DOC files are not supported. Please upload DOCX.";

      log(
        "DOC file detected"
      );
    }

    // =============================
    // Images
    // =============================

    else if (
      mimeType.startsWith("image/")
    ) {
      log("Image detected");

      extractedText =
        material.extractedText || "";

      if (extractedText.trim().length > 0) {
        status = "processed";

        log(
          `Image OCR text received from mobile (${extractedText.length} chars)`
        );
      } else {
        status = "pending_ocr";

        log(
          "Image uploaded without OCR text"
        );
      }
    }

    // =============================
    // Unsupported
    // =============================

    else {
      status =
        "unsupported";

      extractedText =
        "";

      log(
        `Unsupported mime type: ${mimeType}`
      );
    }

    extractedText =
      extractedText.trim();

    // =============================
    // Update Database
    // =============================

    const updateData = {
      extractedText,
    };

    if (
      collectionId ===
      process.env
        .STUDY_MATERIALS_ID
    ) {
      updateData.status =
        status;
    } else {
      updateData.processingStatus =
        status;
    }

    await databases.updateDocument(
      process.env.DATABASE_ID,
      collectionId,
      material.$id,
      updateData
    );

    log(
      "Database updated successfully"
    );

    return res.json({
      success: true,
      documentId:
        material.$id,
      fileName:
        material.fileName,
      mimeType,
      extractedLength:
        extractedText.length,
      status,
    });
  } catch (err) {
    error(
      `ERROR: ${err.message}`
    );

    return res.json({
      success: false,
      error:
        err.message,
    });
  }
};