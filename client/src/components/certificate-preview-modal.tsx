//@ts-nocheck
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { generateCertificatePDF } from "@/lib/certificate-pdf-generator";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import { CERT_TYPE_LABELS, type CertificateType } from "@/pages/certificate-generator";

interface CertificatePreviewModalProps {
  certificate: {
    recipientName: string;
    course: string;
    content?: string;
    certificateId: string;
    createdAt?: string | Date;
    certType?: CertificateType;
    templateFile?: File | null;
    templateUrl?: string | null;
  };
  isOpen: boolean;
  onClose: () => void;
}

export const CertificatePreviewModal = ({
  certificate,
  isOpen,
  onClose,
}: CertificatePreviewModalProps) => {
  
  const [templateBgUrl, setTemplateBgUrl] = useState<string | null>(null);

  // 1. Correct Background Resolution Logic
  useEffect(() => {
    if (certificate?.templateFile) {
      // If a new file was just uploaded in this session
      const url = URL.createObjectURL(certificate.templateFile);
      setTemplateBgUrl(url);
      return () => URL.revokeObjectURL(url);
    } else if (certificate?.templateUrl) {
      // If using a previously uploaded template from the server
      setTemplateBgUrl(certificate.templateUrl);
    } else {
      // Fallback to default
      setTemplateBgUrl("/BGF.png");
    }
  }, [certificate?.templateFile, certificate?.templateUrl]);

 

  // 3. Fixed Download Handler
  const handleDownload = async () => {
  try {
    const certTypeArg = certificate.certType ?? "completion";

    const pdfBlob = await generateCertificatePDF(
      certificate,
      undefined,
      certTypeArg,
      certificate.templateFile ?? undefined,
      certificate.templateUrl ?? undefined
    );

    if (!pdfBlob || pdfBlob.size === 0) {
      throw new Error("Generated PDF is empty");
    }

    const fileName = `${certificate.recipientName
      .replace(/\s+/g, "_")
      .replace(/[^a-zA-Z0-9_]/g, "")}_${certificate.certificateId}.pdf`;

    const url = window.URL.createObjectURL(pdfBlob);

    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }, 100);
  } catch (error) {
    console.error("Failed to download certificate:", error);
  }
};
  const certificateContent =
    certificate.content && certificate.content.trim().length > 0
      ? certificate.content
      : `Successfully completed course in ${certificate.course}`;

  const certTitle = certificate.certType
    ? CERT_TYPE_LABELS[certificate.certType].toUpperCase()
    : "CERTIFICATE OF COMPLETION";

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="max-w-5xl w-full h-fit"
        data-testid="certificate-preview-modal"
      >
        <DialogHeader className="flex flex-row items-center justify-between">
          <DialogTitle>Certificate Preview</DialogTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownload}
            className="flex items-center gap-2 mr-6"
          >
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
        </DialogHeader>

        <div
          className="relative shadow-2xl border mx-auto overflow-hidden"
          style={{
            width: "100%",
            maxWidth: "900px",
            aspectRatio: "1123/794",
            backgroundImage: `url('${templateBgUrl}')`,
            backgroundSize: "100% 100%",
            backgroundRepeat: "no-repeat",
            backgroundPosition: "center",
          }}
          data-testid="certificate-preview"
        >
          {/* Certificate Content Overlay */}
          <div className="relative z-10 w-full h-full">
            {/* Dynamic Title */}
            <div className="absolute w-full" style={{ top: "20.2%" }}>
              <h1
                className="font-bold text-center"
                style={{
                  fontSize: "clamp(14px, 2.2vw, 26px)",
                  color: "rgb(18, 24, 66)",
                  fontFamily: "Helvetica, Arial, sans-serif",
                }}
              >
                {certTitle}
              </h1>
            </div>

            {/* Subtitle */}
            <div className="absolute w-full" style={{ top: "26.5%" }}>
              <p
                className="text-center"
                style={{
                  fontSize: "clamp(10px, 1.2vw, 14px)",
                  color: "rgb(100, 116, 139)",
                  fontFamily: "Helvetica, Arial, sans-serif",
                }}
              >
                This is to certify that
              </p>
            </div>

            {/* Student Name */}
            <div className="absolute w-full" style={{ top: "32%" }}>
              <h2
                className="font-bold text-center"
                style={{
                  fontSize: "clamp(20px, 3.2vw, 36px)",
                  color: "rgb(4, 40, 91)",
                  fontFamily: "Helvetica, Arial, sans-serif",
                }}
                data-testid="preview-recipient-name"
              >
                {certificate.recipientName}
              </h2>
            </div>

            {/* Decorative Line */}
            <div
              style={{
                position: "absolute",
                top: "39%",
                left: "50%",
                transform: "translateX(-50%)",
                width: "31.2%",
                borderTop: "2px solid black",
              }}
            />

            {/* Body Text */}
            <div className="absolute w-full" style={{ top: "43%" }}>
              <p
                className="text-center px-12"
                style={{
                  fontSize: "clamp(12px, 1.4vw, 16px)",
                  color: "rgb(51, 65, 85)",
                  fontFamily: "Helvetica, Arial, sans-serif",
                  lineHeight: "1.7",
                }}
                data-testid="preview-content"
              >
                {certificateContent}
              </p>
            </div>

           
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};