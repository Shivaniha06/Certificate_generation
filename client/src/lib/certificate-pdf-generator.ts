import { jsPDF } from "jspdf";
import dayjs from "dayjs";
import QRCode from "qrcode";

import {
  defaultCertificateTemplate,
  type CertificateData,
  type CertificateTemplate,
} from "../templates/certificate-template";

export const generateCertificatePDF = async (
  certificate: CertificateData,
  template: CertificateTemplate = defaultCertificateTemplate
): Promise<Blob> => {
  const pdf = new jsPDF({
    orientation: template.orientation,
    unit: "pt",
    format: template.pageFormat,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  const backgroundImage = "/BGF.png";

  const loadImage = (
    src: string,
    maxWidth?: number,
    maxHeight?: number,
    quality: number = 0.7,
    format: "jpeg" | "png" = "jpeg"
  ): Promise<{ dataUrl: string; width: number; height: number }> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (maxWidth && width > maxWidth) {
          height = (height * maxWidth) / width;
          width = maxWidth;
        }
        if (maxHeight && height > maxHeight) {
          width = (width * maxHeight) / height;
          height = maxHeight;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject("Canvas context not found");
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl =
          format === "png"
            ? canvas.toDataURL("image/png")
            : canvas.toDataURL("image/jpeg", quality);

        resolve({ dataUrl, width, height });
      };
      img.onerror = () => reject(`Failed to load image: ${src}`);
      img.src = src;
    });

  try {
    const [bg] = await Promise.all([
      loadImage(backgroundImage, 3000, 2000, 1.0, "jpeg"), // background as jpeg
    ]);
    pdf.addImage(bg.dataUrl, "jpeg", 0, 0, pageWidth, pageHeight);

    const outerMargin = 11;
    const innerMargin = 27;

    // Outer border
    pdf.setDrawColor(18, 24, 66);
    pdf.setLineWidth(10);
    pdf.rect(
      outerMargin,
      outerMargin,
      pageWidth - 2 * outerMargin,
      pageHeight - 2 * outerMargin
    );

    // Inner border
    pdf.setDrawColor(2, 132, 199);
    pdf.setLineWidth(1.5);
    pdf.rect(
      innerMargin,
      innerMargin,
      pageWidth - 2 * innerMargin,
      pageHeight - 2 * innerMargin
    );

    // Title
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(18, 24, 66);
    pdf.setFontSize(28);
    const title = "CERTIFICATE OF COMPLETION";
    const titleWidth = pdf.getTextWidth(title);
    pdf.text(title, (pageWidth - titleWidth) / 2, 180);

    // Subtitle
    pdf.setFontSize(14);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(100, 116, 139);
    pdf.text("This is to certify that", pageWidth / 2, 210, { align: "center" });

    // Recipient name
    const yOffset = 22;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(36);
    pdf.setTextColor(4, 40, 91);
    pdf.text(certificate.recipientName, pageWidth / 2, 250 + yOffset, {
      align: "center",
    });

    // Line under name
    pdf.setDrawColor(0, 0, 0);
    pdf.setLineWidth(2);
    pdf.line(
      pageWidth / 2 - 175,
      260 + yOffset,
      pageWidth / 2 + 175,
      260 + yOffset
    );

    // Certificate text
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(16);
    pdf.setTextColor(51, 65, 85);

    const certificateText =
      certificate.content && certificate.content.trim().length > 0
        ? certificate.content
        : `Successfully completed internship on ${certificate.course}`;

    const textWidth = pageWidth - 170;
    const splitText = pdf.splitTextToSize(certificateText, textWidth);

    const lineHeight = 25;
    let startY = 290 + yOffset;

    pdf.setFontSize(16);
    pdf.setTextColor(51, 65, 85);
    splitText.forEach((line, i) => {
      pdf.text(line, pageWidth / 2, startY + i * lineHeight, {
        align: "center",
      });
    });

    // ----------------------------
    // QR Code Section change be in production ==========
    // ----------------------------
    const qrUrl = `http://localhost:3000/certificate-validation?certificateId=${certificate.certificateId}`;

    // const qrUrl = `https://tarcin.in/certificate-validation?certificateId=${certificate.certificateId}`;
    const qrDataUrl = await QRCode.toDataURL(qrUrl);

    const qrSize = 80; // px
    const qrX = 40;
    const qrY = pageHeight - 160; // position above certificate ID
    pdf.addImage(qrDataUrl, "PNG", qrX, qrY, qrSize, qrSize);

    // ----------------------------
    // Certificate footer
    // ----------------------------
    pdf.setFont("courier", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(71, 85, 105);
    pdf.text(`Certificate ID: ${certificate.certificateId}`, 40, pageHeight - 70);
    pdf.text(
      `Issue Date: ${dayjs(certificate.createdAt ?? Date.now()).format(
        "DD/MM/YYYY"
      )}`,
      40,
      pageHeight - 55
    );

    return pdf.output("blob", { compress: false });

  } catch (error) {
    console.error("Error generating PDF:", error);
    return new Blob();
  }
};
