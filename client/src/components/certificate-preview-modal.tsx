import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { generateCertificatePDF } from "@/lib/certificate-pdf-generator";
import dayjs from "dayjs";
import QRCode from "qrcode";

interface CertificatePreviewModalProps {
  certificate: {
    recipientName: string;
    course: string;
    content?: string;
    certificateId: string;
    createdAt?: string | Date;
  };
  isOpen: boolean;
  onClose: () => void;
}

export const CertificatePreviewModal = ({
  certificate,
  isOpen,
  onClose,
}: CertificatePreviewModalProps) => {
  const [qrUrl, setQrUrl] = useState<string>("");

  useEffect(() => {
    const generateQR = async () => {
      const qrValue = `https://tarcin.in/certificate-validation?certificateId=${certificate.certificateId}`;
      try {
        const url = await QRCode.toDataURL(qrValue);
        setQrUrl(url);
      } catch (err) {
        console.error("QR generation failed", err);
      }
    };
    if (certificate?.certificateId) {
      generateQR();
    }
  }, [certificate?.certificateId]);

  const handleDownload = async () => {
    try {
      await generateCertificatePDF(certificate);
    } catch (error) {
      console.error("Failed to download certificate:", error);
    }
  };

  // Match generator logic for content
  const certificateContent =
    certificate.content && certificate.content.trim().length > 0
      ? certificate.content
      : `Successfully completed internship on ${certificate.course}`;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="max-w-5xl w-full h-fit"
        data-testid="certificate-preview-modal"
      >
        <DialogHeader className="flex flex-row items-center justify-between">
          <DialogTitle>Certificate Preview</DialogTitle>
        </DialogHeader>

        <div
          className="relative shadow-2xl border mx-auto"
          style={{
            width: "100%",
            maxWidth: "900px",
            aspectRatio: "1123/794", // A4 landscape ratio
            backgroundImage: "url('/BGF.png')",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
          data-testid="certificate-preview"
        >
          {/* Outer Border */}
          <div
            className="absolute"
            style={{
              top: "11px",
              left: "11px",
              right: "11px",
              bottom: "11px",
              border: "10px solid rgb(18, 24, 66)",
            }}
          ></div>

          {/* Inner Border */}
          <div
            className="absolute"
            style={{
              top: "27px",
              left: "27px",
              right: "27px",
              bottom: "27px",
              border: "1.5px solid rgb(2, 132, 199)",
            }}
          ></div>

          {/* Certificate Content */}
          <div className="relative z-10 w-full h-full">
            {/* Title */}
            <div className="absolute w-full" style={{ top: "20.2%" }}>
              <h1
                className="font-bold text-center"
                style={{
                  fontSize: "clamp(16px, 2.5vw, 28px)",
                  color: "rgb(18, 24, 66)",
                  fontFamily: "Helvetica, Arial, sans-serif",
                }}
              >
                CERTIFICATE OF COMPLETION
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
            ></div>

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

            {/* QR Code */}
            {qrUrl && (
              <img
                src={qrUrl}
                alt="QR Code"
                style={{
                  position: "absolute",
                  bottom: "13%",
                  left: "3.6%",
                  width: "80px",
                  height: "80px",
                }}
              />
            )}

            {/* Certificate ID and Issue Date */}
            <div
              className="absolute text-left"
              style={{
                bottom: "8.8%",
                left: "3.6%",
                fontSize: "clamp(8px, 0.9vw, 10px)",
                color: "rgb(71, 85, 105)",
                fontFamily: "Courier, monospace",
                lineHeight: "1.5",
              }}
            >
              <p>
                Certificate ID:{" "}
                <span data-testid="preview-certificate-id">
                  {certificate.certificateId}
                </span>
              </p>
              <p>
                Issue Date:{" "}
                {dayjs(certificate.createdAt ?? Date.now()).format("DD/MM/YYYY")}
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
