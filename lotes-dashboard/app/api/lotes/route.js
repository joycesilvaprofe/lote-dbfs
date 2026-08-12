import { NextResponse } from "next/server";
import { getAllLotes, tableName } from "../../../lib/dynamo";

export async function GET() {
  try {
    const items = await getAllLotes();
    return NextResponse.json({ status: "Sucesso", table: tableName, total: items.length, data: items });
  } catch (error) {
    console.error(`Erro ao consultar tabela ${tableName}:`, error);
    return NextResponse.json(
      { status: "Error", mensagem: error.message },
      { status: 500 }
    );
  }
}
