import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";

const ambiente = process.env.AMBIENTE || "dev";
const tableName = process.env.LOTE_TABLE_NAME || `lote-${ambiente}`;

const client = new DynamoDBClient({
  region: process.env.AWS_REGION,
});
const ddb = DynamoDBDocumentClient.from(client);

export async function getAllLotes() {
  let items = [];
  let lastEvaluatedKey = undefined;

  do {
    const result = await ddb.send(
      new ScanCommand({
        TableName: tableName,
        ExclusiveStartKey: lastEvaluatedKey,
      })
    );
    items = items.concat(result.Items || []);
    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  items = items.filter(
    (item, index, self) => index === self.findIndex((t) => t.id === item.id)
  );

  return items;
}

export { tableName };
