import { S3Client, ListObjectsV2Command, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const bucket = process.env.AWS_BUCKET_BOLETO || "bb-boletos-dev";
const prefix = "boletos/";

const s3 = new S3Client({ region: process.env.AWS_REGION });

// Chaves seguem o padrão boletos/boleto_{nossoNumero}.pdf (ver modulos/loteFaturamento.js e now/pdf.js no repo saas)
function extrairNossoNumero(key) {
  const m = key.match(/^boletos\/boleto_(.+)\.pdf$/i);
  return m ? m[1] : null;
}

export async function listarBoletosS3() {
  let objetos = [];
  let continuationToken = undefined;

  do {
    const result = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      })
    );
    objetos = objetos.concat(result.Contents || []);
    continuationToken = result.IsTruncated ? result.NextContinuationToken : undefined;
  } while (continuationToken);

  return objetos
    .filter((o) => o.Key && o.Key !== prefix)
    .map((o) => ({
      key: o.Key,
      nossoNumero: extrairNossoNumero(o.Key),
      tamanho: o.Size,
      modificadoEm: o.LastModified,
    }));
}

export async function gerarUrlBoleto(key, expiresIn = 3600) {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn });
}

export { bucket as boletoBucket };
