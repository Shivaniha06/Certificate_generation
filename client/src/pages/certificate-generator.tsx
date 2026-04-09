//@ts-nocheck
import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Upload, User, Settings, Download, Award } from "lucide-react";
import { CertificatePreviewModal } from "@/components/certificate-preview-modal";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { generateCertificatePDF } from "../utils/generateCertificatePDF";

async function downloadBulkZip(certificates, certType, templateFile, templateUrl) {
  const zip = new JSZip();

  for (const cert of certificates) {
    const pdfBlob = await generateCertificatePDF(
      cert,
      undefined,
      certType,
      templateFile,
      templateUrl
    );

    const fileName = `${cert.recipientName.replace(/\s+/g, "_")}.pdf`;
    zip.file(fileName, pdfBlob);
  }

  const zipBlob = await zip.generateAsync({ type: "blob" });
  saveAs(zipBlob, "certificates.zip");
}

// ─── Certificate Type Config ──────────────────────────────────────────────────
export type CertificateType =
  | "completion"
  | "excellence"
  | "achievement"
  | "participation"
  | "appreciation"
  | "merit"
  | "honor"
  | "internship"
  | "training";

export const CERT_TYPE_LABELS: Record<CertificateType, string> = {
  completion: "Certificate of Completion",
  excellence: "Certificate of Excellence",
  achievement: "Certificate of Achievement",
  participation: "Certificate of Participation",
  appreciation: "Certificate of Appreciation",
  merit: "Certificate of Merit",
  honor: "Honor Certificate",
  internship: "Internship Certificate",
  training: "Training Completion Certificate",
};

const CERT_TYPE_OPTIONS = Object.entries(CERT_TYPE_LABELS) as [
  CertificateType,
  string
][];

// ─── Placeholder Config ───────────────────────────────────────────────────────
export interface PlaceholderConfig {
  x: number;
  y: number;
  fontSize: number;
  maxWidth: number;
}

const defaultPlaceholder = (): PlaceholderConfig => ({
  x: 420,
  y: 310,
  fontSize: 36,
  maxWidth: 500,
});

// ─── CSV Download ─────────────────────────────────────────────────────────────
const downloadCSVTemplate = () => {
  const headers = [
    "Name",
    "certID",
    "Course",
    "Department",
    "College",
    "Content",
    "Duration",
    "DOB",
  ];

  const sampleData = [
    "Arman",
    "CERT001",
    "Web Development",
    "Computer Science",
    "XYZ College",
    "Successfully completed internship",
    "6 months",
    "2000-01-01",
  ];

  const csvContent = headers.join(",") + "\n" + sampleData.join(",") + "\n";
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", "certificate_csv_template.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

// ─── Template Upload Sub-component ───────────────────────────────────────────
function TemplateUploadCard({
  type,
  templateFiles,
  setTemplateFiles,
  templateUrls,
  setTemplateUrls,
  placeholderConfigs,
  setPlaceholderConfigs,
}: {
  type: CertificateType;
  templateFiles: Record<CertificateType, File | null>;
  setTemplateFiles: React.Dispatch<
    React.SetStateAction<Record<CertificateType, File | null>>
  >;

  templateUrls: Record<CertificateType, string | null>;
  setTemplateUrls: React.Dispatch<
    React.SetStateAction<Record<CertificateType, string | null>>
  >;

  placeholderConfigs: Record<CertificateType, PlaceholderConfig>;
  setPlaceholderConfigs: React.Dispatch<
    React.SetStateAction<Record<CertificateType, PlaceholderConfig>>
  >;
}) {
  const file = templateFiles[type];
  const config = placeholderConfigs[type];

  const { toast } = useToast();

  const handleTemplateUpload = async (uploadedFile: File) => {
    try {
      // ✅ Immediately show selected file in UI
      setTemplateFiles((prev) => ({ ...prev, [type]: uploadedFile }));

      // 1️⃣ Upload template to backend
      const formData = new FormData();
      formData.append("template", uploadedFile);

      const res = await fetch("/apiv1/api/templates/upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        throw new Error("Template upload failed");
      }

      const result = await res.json();

      if (result.templateUrl) {
        // 2️⃣ Save URL in state
        setTemplateUrls((prev) => ({ ...prev, [type]: result.templateUrl }));

        toast({
          title: "Template uploaded successfully",
          description: "Template saved and ready for certificate generation.",
        });
      } else {
        throw new Error("Template URL not received from backend");
      }

      // 3️⃣ Auto-detect placeholder position
      if (uploadedFile.type.startsWith("image/")) {
        const img = new Image();
        const url = URL.createObjectURL(uploadedFile);

        img.onload = () => {
          const { naturalWidth: w, naturalHeight: h } = img;

          setPlaceholderConfigs((prev) => ({
            ...prev,
            [type]: {
              x: Math.round(w * 0.5),
              y: Math.round(h * 0.45),
              fontSize: Math.round(w * 0.035),
              maxWidth: Math.round(w * 0.55),
            },
          }));

          URL.revokeObjectURL(url);
        };

        img.src = url;
      }
    } catch (error: any) {
      console.error("Template upload error:", error);

      toast({
        title: "Template Upload Failed",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });

      // ❌ reset if upload fails
      setTemplateFiles((prev) => ({ ...prev, [type]: null }));
      setTemplateUrls((prev) => ({ ...prev, [type]: null }));
    }
  };

  const updateConfig = (key: keyof PlaceholderConfig, val: number) => {
    setPlaceholderConfigs((prev) => ({
      ...prev,
      [type]: { ...prev[type], [key]: val },
    }));
  };

  return (
    <div className="space-y-4 mt-4">
      {/* Drop zone */}
      <div
        className={`border-2 border-dashed rounded-lg p-5 text-center transition-colors ${
          file ? "border-green-400 bg-green-50" : "border-gray-300 hover:border-primary"
        }`}
      >
        <Upload className="h-8 w-8 mx-auto mb-2 text-gray-400" />
        <p className="text-sm text-gray-600 mb-1">
          {file ? `Selected: ${file.name}` : "Upload template (PNG / JPG / PDF)"}
        </p>

        {templateUrls[type] && (
          <p className="text-xs text-green-600 break-all">
            Uploaded URL: {templateUrls[type]}
          </p>
        )}

        {file && (
          <p className="text-xs text-gray-500 mt-2">
            Auto-detected — Name at ({config.x}, {config.y}), font {config.fontSize}px, max
            width {config.maxWidth}px
          </p>
        )}

        <Input
          id={`template-${type}`}
          type="file"
          accept=".png,.jpg,.jpeg,.pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleTemplateUpload(f);

            // ✅ important fix (allows selecting same file again)
            e.target.value = "";
          }}
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => document.getElementById(`template-${type}`)?.click()}
        >
          {file ? "Change File" : "Choose File"}
        </Button>
      </div>

      {/* Placeholder config */}
      {file && (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
            Placeholder Config (auto-detected — adjust if needed)
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(
              [
                { key: "x", label: "X Position (px)" },
                { key: "y", label: "Y Position (px)" },
                { key: "fontSize", label: "Font Size (px)" },
                { key: "maxWidth", label: "Max Width (px)" },
              ] as { key: keyof PlaceholderConfig; label: string }[]
            ).map(({ key, label }) => (
              <div key={key} className="space-y-1">
                <Label className="text-xs">{label}</Label>
                <Input
                  type="number"
                  value={config[key]}
                  onChange={(e) => updateConfig(key, Number(e.target.value))}
                  className="h-8 text-sm"
                />
              </div>
            ))}
          </div>

          <p className="text-xs text-gray-400 mt-1">
            Text is clipped to Max Width — design overwrite will never happen.
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function CertificateGenerator() {
  const [method, setMethod] = useState<"bulk" | "single">("single");
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [bulkCourseCode, setBulkCourseCode] = useState("");
  const [singleCourseCode, setSingleCourseCode] = useState("");
  const [previewCert, setPreviewCert] = useState<any>(null);

  const [certType, setCertType] = useState<CertificateType>("completion");

  const [templateFiles, setTemplateFiles] = useState<
    Record<CertificateType, File | null>
  >({
    completion: null,
    excellence: null,
    achievement: null,
    participation: null,
    appreciation: null,
    merit: null,
    honor: null,
    internship: null,
    training: null,
  });

  const [placeholderConfigs, setPlaceholderConfigs] = useState<
    Record<CertificateType, PlaceholderConfig>
  >({
    completion: defaultPlaceholder(),
    excellence: defaultPlaceholder(),
    achievement: defaultPlaceholder(),
    participation: defaultPlaceholder(),
    appreciation: defaultPlaceholder(),
    merit: defaultPlaceholder(),
    honor: defaultPlaceholder(),
    internship: defaultPlaceholder(),
    training: defaultPlaceholder(),
  });

  const [templateUrls, setTemplateUrls] = useState<
    Record<CertificateType, string | null>
  >({
    completion: null,
    excellence: null,
    achievement: null,
    participation: null,
    appreciation: null,
    merit: null,
    honor: null,
    internship: null,
    training: null,
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Single certificate mutation
  const singleCertMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await fetch(`/apiv1/api/certificates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to generate certificate");
      }

      return response.json();
    },
    onSuccess: (data) => {
      toast({ title: "Certificate generated successfully!" });

      queryClient.invalidateQueries({ queryKey: ["/apiv1/api/certificates"] });
      queryClient.invalidateQueries({ queryKey: ["/apiv1/api/stats"] });

     setPreviewCert({
  ...data,
  certType,
  templateFile: templateFiles[certType] ?? null,
  templateUrl: templateUrls[certType] ?? null,
});
    },
    onError: (error: any) => {
      toast({
        title: "Failed to generate certificate",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
    },
  });

  // Bulk certificate mutation
  const bulkCertMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await fetch(`/apiv1/api/certificates/bulk`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to process bulk certificates");
      }

      return response.json();
    },
    onSuccess: async (data) => {
  toast({
    title: `Bulk certificates generated successfully!`,
    description: `Generated ${data.count} certificates`,
  });

  await downloadBulkZip(
    data.certificates,
    certType,
    templateFiles[certType],
    templateUrls[certType]
  );

  queryClient.invalidateQueries({ queryKey: ["/api/certificates"] });
  queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
  queryClient.invalidateQueries({ queryKey: ["/api/batches"] });
},
    onError: (error: any) => {
      toast({
        title: "Failed to generate bulk certificates",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
    },
  });

  const handleSingleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);

    if (!templateUrls[certType]) {
      toast({
        title: "Template Missing",
        description: "Please upload a template before generating certificate",
        variant: "destructive",
      });
      return;
    }

    const data = {
      recipientName: formData.get("recipientName") as string,
      course: formData.get("course") as string,
      courseCode: singleCourseCode,
      department: (formData.get("department") as string) || "",
      college: (formData.get("college") as string) || "",
      duration: (formData.get("duration") as string) || "",
      content: (formData.get("content") as string) || "",
      dob: (formData.get("dob") as string) || undefined,

      templateUrl: templateUrls[certType],
      certType: certType,
    };

    singleCertMutation.mutate(data);
  };

 const handleBulkSubmit = (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();

  if (!csvFile) {
    toast({ title: "Please select a CSV file", variant: "destructive" });
    return;
  }

  if (!templateUrls[certType]) {
    toast({
      title: "Template Missing",
      description: "Please upload a template before generating bulk certificates",
      variant: "destructive",
    });
    return;
  }

  // ✅ this collects year + courseCode automatically
  const formData = new FormData(e.currentTarget);

  // ✅ add csv manually
  formData.append("csv", csvFile);

  // ✅ add templateUrl + certType
  formData.append("templateUrl", templateUrls[certType]);
  formData.append("certType", certType);

  bulkCertMutation.mutate(formData);
};
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-semibold text-gray-900" data-testid="page-title">
          Certificate Generator
        </h2>
        <p className="text-sm text-gray-500 mt-1" data-testid="page-subtitle">
          Create professional certificates individually or in bulk
        </p>

        <Button
          onClick={downloadCSVTemplate}
          variant="outline"
          className="mt-3 flex items-center space-x-2"
          data-testid="button-download-csv-template"
        >
          <Download className="h-4 w-4" />
          <span>Download CSV Template</span>
        </Button>
      </div>

      {/* Method selection */}
      <Card className="shadow-material">
        <CardContent className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            Select Generation Method
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Button
              variant={method === "bulk" ? "default" : "outline"}
              className="p-6 h-auto justify-start"
              onClick={() => setMethod("bulk")}
              data-testid="button-bulk-method"
            >
              <div className="text-center w-full">
                <Upload className="h-8 w-8 mx-auto mb-3" />
                <h4 className="text-lg font-medium mb-2">Bulk Generation</h4>
                <p className="text-sm opacity-70">Upload CSV for multiple certificates</p>
              </div>
            </Button>

            <Button
              variant={method === "single" ? "default" : "outline"}
              className="p-6 h-auto justify-start"
              onClick={() => setMethod("single")}
              data-testid="button-single-method"
            >
              <div className="text-center w-full">
                <User className="h-8 w-8 mx-auto mb-3" />
                <h4 className="text-lg font-medium mb-2">Individual Generation</h4>
                <p className="text-sm opacity-70">Create single certificate manually</p>
              </div>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Certificate Type */}
      <Card className="shadow-material">
        <CardContent className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Award className="h-5 w-5" /> Certificate Type
          </h3>

          <div className="max-w-sm">
            <Label htmlFor="certType">Select Type</Label>

            <Select value={certType} onValueChange={(val) => setCertType(val as CertificateType)}>
              <SelectTrigger id="certType" data-testid="select-cert-type" className="mt-1">
                <SelectValue placeholder="Choose certificate type" />
              </SelectTrigger>

              <SelectContent>
                {CERT_TYPE_OPTIONS.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Template Upload */}
      <Card className="shadow-material">
        <CardContent className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-1 flex items-center gap-2">
            <Upload className="h-5 w-5" /> Template —{" "}
            <span className="text-sm font-normal text-gray-500">
              {CERT_TYPE_LABELS[certType]}
            </span>
          </h3>

          <p className="text-xs text-gray-500 mb-2">
            Each certificate type stores its own template and placeholder settings.
          </p>

          <TemplateUploadCard
            type={certType}
            templateFiles={templateFiles}
            setTemplateFiles={setTemplateFiles}
            templateUrls={templateUrls}
            setTemplateUrls={setTemplateUrls}
            placeholderConfigs={placeholderConfigs}
            setPlaceholderConfigs={setPlaceholderConfigs}
          />
        </CardContent>
      </Card>

      {/* Bulk Form */}
      {method === "bulk" && (
        <Card className="shadow-material">
          <CardContent className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Bulk Certificate Generation
            </h3>

            <form onSubmit={handleBulkSubmit} className="space-y-6">
              <div>
                <Label htmlFor="csv-upload">CSV File Upload</Label>

                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-primary transition-colors mt-2">
                  <Upload className="h-12 w-12 text-gray-400 mx-auto mb-2" />

                  <p className="text-sm text-gray-600 mb-2">
                    Drop your CSV file here or click to browse
                  </p>

                  <Input
                    id="csv-upload"
                    type="file"
                    accept=".csv"
                    onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                    className="hidden"
                    data-testid="input-csv-upload"
                  />

                  <Button
                    type="button"
                    variant="link"
                    onClick={() => document.getElementById("csv-upload")?.click()}
                    data-testid="button-choose-file"
                  >
                    Choose File
                  </Button>

                  {csvFile && (
                    <p className="text-sm text-green-600 mt-2">Selected: {csvFile.name}</p>
                  )}
                </div>

                <p className="text-xs text-gray-500 mt-2">
                  Required columns: Name, certID, Course, Department, College, Content, Duration, DOB
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="courseCode">Course Code</Label>
                  <Input
                    id="courseCode"
                    name="courseCode"
                    placeholder="e.g., FSW, DSA, MOB"
                    data-testid="input-course-code"
                    value={bulkCourseCode}
                    onChange={(e) => setBulkCourseCode(e.target.value.toUpperCase())}
                  />
                </div>

                <div>
                  <Label htmlFor="year">Year</Label>
                  <Input
                    id="year"
                    name="year"
                    type="number"
                    defaultValue={new Date().getFullYear()}
                    data-testid="input-year"
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={bulkCertMutation.isPending}
                className="w-full"
                data-testid="button-generate-bulk"
              >
                <Settings className="h-4 w-4 mr-2" />
                {bulkCertMutation.isPending ? "Generating..." : "Generate Certificates"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Single Form */}
      {method === "single" && (
        <Card className="shadow-material">
          <CardContent className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Individual Certificate Generation
            </h3>

            <form onSubmit={handleSingleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="recipientName">Recipient Name *</Label>
                  <Input
                    id="recipientName"
                    name="recipientName"
                    required
                    placeholder="Enter full name"
                    data-testid="input-recipient-name"
                  />
                </div>

                <div>
                  <Label htmlFor="course">Course *</Label>
                  <Input
                    id="course"
                    name="course"
                    required
                    placeholder="Enter course name"
                    data-testid="input-course"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="courseCode">Course Code *</Label>
                  <Input
                    id="courseCode"
                    name="courseCode"
                    required
                    placeholder="Enter course code (e.g., CS101)"
                    data-testid="input-course-code"
                    value={singleCourseCode}
                    onChange={(e) => setSingleCourseCode(e.target.value.toUpperCase())}
                  />
                </div>

                <div>
                  <Label htmlFor="college">College/Institution *</Label>
                  <Input
                    id="college"
                    name="college"
                    required
                    placeholder="Enter institution name"
                    data-testid="input-college"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <Label htmlFor="dob">Date of Birth *</Label>
                <Input
                  id="dob"
                  name="dob"
                  type="date"
                  required
                  placeholder="Select date of birth"
                  data-testid="input-dob"
                />
              </div>

              <div>
                <Label htmlFor="content">Additional Content</Label>
                <Textarea
                  id="content"
                  name="content"
                  required
                  rows={3}
                  placeholder="Any additional information for the certificate"
                  data-testid="textarea-content"
                />
              </div>

              <div className="flex space-x-4">
                <Button
                  type="submit"
                  disabled={singleCertMutation.isPending}
                  className="flex-1"
                  data-testid="button-generate-single"
                >
                  <User className="h-4 w-4 mr-2" />
                  {singleCertMutation.isPending ? "Generating..." : "Generate Certificate"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Preview Modal */}
      {previewCert && (
        <CertificatePreviewModal
          certificate={previewCert}
          isOpen={!!previewCert}
          onClose={() => setPreviewCert(null)}
        />
      )}
    </div>
  );
}