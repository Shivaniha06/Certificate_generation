import { jsPDF } from "jspdf";
import {
  defaultCertificateTemplate,
  type CertificateData,
  type CertificateTemplate,
} from "../templates/certificate-template";
import type { CertificateType } from "../pages/certificate-generator";

const CERT_TYPE_PDF_TITLES: Record<CertificateType, string> = {
  completion: "CERTIFICATE OF COMPLETION",
  excellence: "CERTIFICATE OF EXCELLENCE",
  achievement: "CERTIFICATE OF ACHIEVEMENT",
  participation: "CERTIFICATE OF PARTICIPATION",
  appreciation: "CERTIFICATE OF APPRECIATION",
  merit: "CERTIFICATE OF MERIT",
  honor: "HONOR CERTIFICATE",
  internship: "INTERNSHIP CERTIFICATE",
  training: "TRAINING COMPLETION CERTIFICATE",
};

export const generateCertificatePDF = async (
  certificate: CertificateData,
  template: CertificateTemplate = defaultCertificateTemplate,
  certType: CertificateType = "completion",
  templateFile?: File,
  templateUrl?: string
): Promise<Blob> => {
  try {
    const pdf = new jsPDF({
      orientation: template.orientation,
      unit: "pt",
      format: template.pageFormat,
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const loadImage = (
      src: string
    ): Promise<{ dataUrl: string; format: "PNG" | "JPEG" }> =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";

        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;

          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas context not found"));
            return;
          }

          ctx.drawImage(img, 0, 0);

          const isPng = src.toLowerCase().endsWith(".png");
          const format = isPng ? "PNG" : "JPEG";

          const dataUrl = isPng
            ? canvas.toDataURL("image/png")
            : canvas.toDataURL("image/jpeg", 1.0);

          resolve({ dataUrl, format });
        };

        img.onerror = () =>
          reject(new Error(`Failed to load image: ${src}`));

        img.src = src;
      });

    const loadBackground = async () => {
      if (templateFile) {
        return new Promise<{ dataUrl: string; format: "PNG" | "JPEG" }>(
          (resolve, reject) => {
            const reader = new FileReader();

            reader.onload = (e) => {
              const dataUrl = e.target?.result as string;
              const isPng = templateFile.type.includes("png");

              resolve({
                dataUrl,
                format: isPng ? "PNG" : "JPEG",
              });
            };

            reader.onerror = reject;
            reader.readAsDataURL(templateFile);
          }
        );
      }

      if (templateUrl) {
        return await loadImage(templateUrl);
      }

      throw new Error("No template uploaded");
    };

    const bg = await loadBackground();

    pdf.addImage(bg.dataUrl, bg.format, 0, 0, pageWidth, pageHeight);

    // ===== TITLE =====
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(18, 24, 66);
    pdf.setFontSize(28);

    const title =
      CERT_TYPE_PDF_TITLES[certType] ??
      "CERTIFICATE OF COMPLETION";

    pdf.text(title, pageWidth / 2, 180, { align: "center" });

    // ===== SUBTITLE =====
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(14);
    pdf.setTextColor(100, 116, 139);
    pdf.text("This is to certify that", pageWidth / 2, 210, {
      align: "center",
    });

    // ===== NAME =====
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(36);
    pdf.setTextColor(4, 40, 91);
    pdf.text(certificate.recipientName, pageWidth / 2, 272, {
      align: "center",
    });

    // ===== DESCRIPTION =====
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(16);
    pdf.setTextColor(51, 65, 85);

    const certificateText =
      certificate.content?.trim() ||
      `Successfully completed internship on ${certificate.course}`;

    const splitText = pdf.splitTextToSize(
      certificateText,
      pageWidth - 170
    );

    let startY = 320;
    splitText.forEach((line: string, i: number) => {
      pdf.text(line, pageWidth / 2, startY + i * 24, {
        align: "center",
      });
    });

    return pdf.output("blob");
  } catch (error) {
    console.error("Error generating PDF:", error);
    throw error;
  }
};