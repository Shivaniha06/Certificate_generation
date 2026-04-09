import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertCertificateSchema, insertLetterSchema } from "./shared/schema";
import { z } from "zod";
import multer from "multer";
import { v4 as uuid } from 'uuid';
import bcrypt from "bcrypt"; // if passwords are hashed

import path from "path";
import fs from "fs";


const upload = multer({ storage: multer.memoryStorage() });

const templateStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(process.cwd(), "uploads/templates");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});

const uploadTemplate = multer({ storage: templateStorage });

export async function registerRoutes(app: Express): Promise<Server> {
  // Certificate count route - MUST be before :id route
  app.get("/api/certificates/count", async (req, res) => {
    const search = req.query.search as string | undefined;
    const count = await storage.getCertificatesCount(search);
    res.json({ count });
  });

 app.post("/api/templates/upload", uploadTemplate.single("template"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No template uploaded" });

    const templateUrl = `http://localhost:5000/uploads/templates/${req.file.filename}`;

    res.json({ templateUrl });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Template upload failed" });
  }
});

  // Certificate routes
  app.get("/api/certificates", async (req, res) => {
    try {
      const search = req.query.search as string;
      const limit = parseInt(req.query.limit as string) || 20;
      const offset = parseInt(req.query.offset as string) || 0;

      const certificates = await storage.getCertificates(search, limit, offset);
      res.json(certificates);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch certificates" });
    }
  });

  app.get("/api/certificates/:id", async (req, res) => {
    try {
      const certificate = await storage.getCertificate(req.params.id);
      if (!certificate) {
        return res.status(404).json({ error: "Certificate not found" });
      }
      res.json(certificate);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch certificate" });
    }
  });

  app.post("/api/certificates", async (req, res) => {
    try {
      // Validate input with Zod (dob is still a string here)
      const validatedData = insertCertificateSchema.parse(req.body);

      // Convert dob string (if provided) to JS Date for PostgreSQL
      const dobDate = validatedData.dob ? new Date(validatedData.dob) : undefined;

      // Auto-generate certificateId if not provided
      if (!validatedData.certificateId) {
        const year = new Date().getFullYear();
        const courseCode = validatedData.courseCode || "";
        const sequenceStart = await storage.getNextCertificateSequence(year, courseCode);
        const certificateId = `TR-${year}/${courseCode}/${sequenceStart.toString().padStart(5, "0")}`;
        validatedData.certificateId = certificateId;
        await storage.updateCertificateSequence(year, courseCode, sequenceStart);
      }

      // Insert into DB, passing dob as Date
      const certificate = await storage.createCertificate({
        ...validatedData,
        dob: dobDate, // <-- pass Date object here
      });

      res.status(201).json(certificate);
    } catch (error: any) {
      console.error("Error creating certificate:", error);

      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid data", details: error.errors });
      }

      res.status(500).json({ error: "Failed to create certificate" });
    }
  });

  // Bulk certificate creation from CSV
  // Bulk certificate creation from CSV
  app.post(
  "/api/certificates/bulk",
  upload.fields([{ name: "csv", maxCount: 1 }]),
  async (req, res) => {
    try {
      const files = req.files as { [fieldname: string]: Express.Multer.File[] };

      if (!files || !files.csv || files.csv.length === 0) {
        return res.status(400).json({ error: "No CSV file provided" });
      }

      const csvFile = files.csv[0];
      const csvContent = csvFile.buffer.toString("utf-8");

      const lines = csvContent.split("\n").filter((line) => line.trim());
      if (lines.length < 2) {
        return res.status(400).json({ error: "CSV file must have at least one data row" });
      }

      // Read from body
      const templateUrl = req.body.templateUrl;
      const certType = req.body.certType || "completion";
      const yearRaw = req.body.year;
      const courseCode = req.body.courseCode;

      if (!templateUrl) {
        return res.status(400).json({ error: "templateUrl missing" });
      }

      if (!courseCode) {
        return res.status(400).json({ error: "Missing 'courseCode' field" });
      }

      const year = parseInt(yearRaw, 10);
      if (isNaN(year)) {
        return res.status(400).json({ error: "Invalid or missing 'year' field" });
      }

      // Normalize headers
      const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());

      const requiredHeaders = ["name", "course", "department", "college", "duration"];
      const missingHeaders = requiredHeaders.filter((h) => !headers.includes(h));

      if (missingHeaders.length > 0) {
        return res.status(400).json({
          error: `Missing required columns: ${missingHeaders.join(", ")}`,
        });
      }

      // Create batch
      const batch = await storage.createBatch({
        id: uuid(),
        name: csvFile.originalname.replace(".csv", ""),
        type: `certificate-${certType}`,
        csvFileName: csvFile.originalname,
        totalDocuments: lines.length - 1,
        createdAt: new Date(),
      });

      const sequenceStart = await storage.getNextCertificateSequence(year, courseCode);
      let sequence = sequenceStart;

      const certificatesToCreate: any[] = [];

      for (let i = 1; i < lines.length; i++) {
        const data = lines[i].split(",").map((d) => d.trim());
        const row: Record<string, string> = {};

        headers.forEach((header, idx) => {
          row[header] = data[idx] || "";
        });

        // Parse DOB safely
        const dobValue = row["dob"] || row["dateofbirth"] || row["date_of_birth"];
        let dob: Date | undefined = undefined;

        if (dobValue && dobValue.trim() !== "") {
          const clean = dobValue.trim();

          if (/^\d{2}-\d{2}-\d{4}$/.test(clean)) {
            const [dd, mm, yyyy] = clean.split("-");
            dob = new Date(`${yyyy}-${mm}-${dd}`);
          } else if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
            dob = new Date(clean);
          } else {
            const parsed = new Date(clean);
            if (!isNaN(parsed.getTime())) dob = parsed;
          }

          if (dob && isNaN(dob.getTime())) dob = undefined;
        }

        if (row.name && row.course) {
          const certificateId = `TR-${year}/${courseCode}/${sequence
            .toString()
            .padStart(5, "0")}`;

          certificatesToCreate.push({
            id: uuid(),
            certificateId,
            recipientName: row.name,
            course: row.course,
            courseCode,
            department: row.department || "",
            college: row.college || "",
            duration: row.duration || "",
            content: row.content || "",
            dob,
            batchId: batch.id,
            createdAt: new Date(),
            templateUrl,
          });

          sequence++;
        }
      }

      console.log("Certificates to create:", certificatesToCreate.length);

      if (certificatesToCreate.length === 0) {
        return res.status(400).json({
          error: "No valid rows found in CSV. Check headers and data.",
        });
      }

      const createdCertificates = await storage.createCertificates(certificatesToCreate);

      await storage.updateCertificateSequence(year, courseCode, sequence - 1);

      res.status(201).json({
        batch,
        certificates: createdCertificates,
        count: createdCertificates.length,
      });
    } catch (error) {
      console.error("Bulk certificate creation error:", error);
      res.status(500).json({ error: "Failed to process bulk certificates" });
    }
  }
);


//delete certificate 
app.delete("/api/certificates/:id", async (req, res) => {
  try {
    const id = req.params.id;

    const cert = await storage.getCertificate(id);
    if (!cert) return res.status(404).json({ error: "Certificate not found" });

    await storage.deleteCertificate(id);

    res.json({ message: "Certificate deleted successfully" });
  } catch (error) {
    console.error("Delete certificate error:", error);
    res.status(500).json({ error: "Failed to delete certificate" });
  }
});


//delete letter
app.delete("/api/letters/:id", async (req, res) => {
  try {
    const id = req.params.id;

    const letter = await storage.getLetter(id);
    if (!letter) return res.status(404).json({ error: "Letter not found" });

    await storage.deleteLetter(id);

    res.json({ message: "Letter deleted successfully" });
  } catch (error) {
    console.error("Delete letter error:", error);
    res.status(500).json({ error: "Failed to delete letter" });
  }
});

//delete batch
app.delete("/api/batches/:id", async (req, res) => {
  try {
    const batchId = req.params.id;

    await storage.deleteBatchWithDocuments(batchId);

    res.json({ message: "Batch deleted successfully" });
  } catch (error) {
    console.error("Delete batch error:", error);
    res.status(500).json({ error: "Failed to delete batch" });
  }
});


  // Letter count route - MUST be before :id route
  app.get("/api/letters/count", async (req, res) => {
    const search = req.query.search as string | undefined;
    const count = await storage.getLettersCount(search);
    res.json({ count });
  });

  // Letter routes
  app.get("/api/letters", async (req, res) => {
    try {
      const search = req.query.search as string;
      const limit = parseInt(req.query.limit as string) || 20;
      const offset = parseInt(req.query.offset as string) || 0;
      const letterType = req.query.letterType as string | undefined;

      const letters = await storage.getLetters(search, limit, offset, undefined, letterType);
      res.json(letters);
    } catch (error) {
      console.error('Error fetching letters:', error);
      res.status(500).json({ error: "Failed to fetch letters" });
    }
  });

  app.get("/api/letters/:id", async (req, res) => {
    try {
      const letter = await storage.getLetter(req.params.id);
      if (!letter) {
        return res.status(404).json({ error: "Letter not found" });
      }
      res.json(letter);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch letter" });
    }
  });

  app.post("/api/letters", async (req, res) => {
    try {
      // Sanitize incoming data to avoid nulls
      const sanitizedData = {
        ...req.body,
        courseName: req.body.courseName ?? "", // default if missing/null
        completionDate: req.body.completionDate ?? "",
        email: req.body.email ?? "",
        position: req.body.position ?? "",
        department: req.body.department ?? "",
        stipend: req.body.stipend ?? "",
        duration: req.body.duration ?? "",
        grade: req.body.grade ?? "",
        notes: req.body.notes ?? "",
        letterType: req.body.letterType ?? "completion",
        batchId: req.body.batchId ?? null,
        recipientName: req.body.recipientName ?? "",
        startDate: req.body.startDate ?? "",
        endDate: req.body.endDate ?? "",
        projectTitle: req.body.projectTitle ?? "",

      };

      const validatedData = insertLetterSchema.parse(sanitizedData);

      const letter = await storage.createLetter(validatedData);
      res.status(201).json(letter);
    } catch (error) {
      if (error instanceof z.ZodError) {
        console.error("Validation error:", error.errors);
        return res.status(400).json({ error: "Invalid data", details: error.errors });
      }
      console.error(error);
      res.status(500).json({ error: "Failed to create letter" });
    }
  });

  // Bulk letter creation from CSV
  app.post("/api/letters/bulk", upload.single('csv'), async (req, res) => {
    try {
      const files = req.files as { [fieldname: string]: Express.Multer.File[] };

      if (!files || !files.csv || files.csv.length === 0) {
        return res.status(400).json({ error: "No CSV file provided" });
      }

      const csvFile = files.csv[0];
      const templateFile = files.template ? files.template[0] : null;

      const templateNotes = req.body.templateNotes || "";
      const csvContent = csvFile.buffer.toString("utf-8");
      const lines = csvContent.split('\n').filter(line => line.trim());

      if (lines.length < 2) {
        return res.status(400).json({ error: "No valid rows found in CSV" });
      }

      // Normalize headers
      const headers = lines[0].split(',').map(h => h.trim().toLowerCase());

      // Common header mappings
      const headerMap: Record<string, string> = {
        "recipientname": "Name",
        "name": "Name",
        "coursename": "Course",
        "course": "Course",
        "course_name": "Course",   // <-- add this line
        "startdate": "StartDate",
        "enddate": "EndDate",
        "completiondate": "CompletionDate",
        "position": "Position",
        "duration": "Duration",
        "internid": "InternId",
        "intern_id": "InternId",
        "projecttitle": "ProjectTitle",
        "project_title": "ProjectTitle",
        "letterdate": "LetterDate",
        "letter_date": "LetterDate",
      };


      // Create batch entry in DB
      const batch = await storage.createBatch({
        id: uuid(),
        name: csvFile.originalname.replace(".csv", ""),
        type: `letter-${letterType}`,
        csvFileName: csvFile.originalname,
        totalDocuments: lines.length - 1,
        createdAt: new Date(),
      });


      const letters = [];

      for (let i = 1; i < lines.length; i++) {
        const data = lines[i].split(',').map(d => d.trim());
        const row: Record<string, string> = {};

        headers.forEach((header, index) => {
          const mappedHeader = headerMap[header] || header;
          if (data[index] && data[index].trim() !== '') {
            row[mappedHeader] = data[index].trim();
          }
        });



        if (row.Name) {
          letters.push({
            recipientName: row.Name,
            letterType,
            batchId: batch.id,
            ...(row.Position && { position: row.Position }),
            ...(row.StartDate && { startDate: row.StartDate }),
            ...(row.EndDate && { endDate: row.EndDate }),
            ...(row.Course && { courseName: row.Course }),
            ...(row.Duration && { duration: row.Duration }),
            ...(row.CompletionDate && { completionDate: row.CompletionDate }),

            ...(row.InternId && { internId: row.InternId }),
            ...(row.ProjectTitle && { projectTitle: row.ProjectTitle }),
            ...(row.LetterDate && { letterDate: row.LetterDate }),
          });
        }

      }

      if (letters.length === 0) {
        return res.status(400).json({ error: "No valid rows found in CSV" });
      }

      const createdLetters = await storage.createLetters(letters);

      res.status(201).json({
        batch,
        letters: createdLetters,
        count: createdLetters.length
      });

    } catch (error) {
      console.error('Bulk letter creation error:', error);
      res.status(500).json({ error: "Failed to process bulk letters" });
    }
  });

  // Batch routes
  app.get("/api/batches", async (req, res) => {
    const limit = parseInt(req.query.limit as string) || 20;
    const offset = parseInt(req.query.offset as string) || 0;

    const data = await storage.getBatches(limit, offset);
    const total = await storage.getBatchesCount();

    res.json({ data, total, limit, offset });
  });



  app.get("/api/batches/:id/certificates", async (req, res) => {
    try {
      const certificates = await storage.getCertificatesByBatch(req.params.id);
      res.json(certificates);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch batch certificates" });
    }
  });

  app.get("/api/batches/:id/letters", async (req, res) => {
    try {
      const letters = await storage.getLettersByBatch(req.params.id);
      res.json(letters);
    } catch (error) {
      console.error("Error fetching batch letters:", error);
      res.status(500).json({ error: "Failed to fetch batch letters" });
    }
  });

  // Batches count route
  app.get("/api/batches/count", async (_req, res) => {
    const count = await storage.getBatchesCount();
    res.json({ count });
  });

  app.post("/apiv1/login", async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ message: "Username and password required" });
      }

      const user = await storage.getUserByUsername(username);

      if (!user) {
        return res.status(401).json({ message: "Invalid username or password" });
      }
      if (user.password !== password) {
        return res.status(401).json({ message: "Invalid username or password" });
      }

      const token = "user_token_here";
      res.json({ token });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ message: "Server error" });
    }
  });



  // Stats route
  app.get("/api/stats", async (req, res) => {
    try {
      const stats = await storage.getStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch stats" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}