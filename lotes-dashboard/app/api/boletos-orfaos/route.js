import { NextResponse } from "next/server";
import { getAllLotes } from "../../../lib/dynamo";
import { listarBoletosS3, boletoBucket } from "../../../lib/s3";

function normalizar(nossoNumero) {
  if (!nossoNumero) return null;
  const semZeros = String(nossoNumero).replace(/^0+/, "");
  return semZeros || String(nossoNumero);
}

export async function GET() {
  try {
    const [lotes, boletosS3] = await Promise.all([getAllLotes(), listarBoletosS3()]);

    const nossoNumerosAtivos = new Set(
      lotes
        .map((item) => normalizar(item?.boleto?.nossoNumero))
        .filter(Boolean)
    );

    const orfaos = boletosS3.filter((b) => {
      const chave = normalizar(b.nossoNumero);
      return chave && !nossoNumerosAtivos.has(chave);
    });

    return NextResponse.json({
      status: "Sucesso",
      bucket: boletoBucket,
      totalBoletosS3: boletosS3.length,
      totalLotesAtivos: lotes.length,
      totalOrfaos: orfaos.length,
      data: orfaos,
    });
  } catch (error) {
    console.error("Erro ao cruzar boletos S3 x lotes DynamoDB:", error);
    return NextResponse.json({ status: "Error", mensagem: error.message }, { status: 500 });
  }
}
