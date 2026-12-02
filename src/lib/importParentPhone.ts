import type { prisma } from "@/lib/db";
type ImportTransaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
import { createHash } from "crypto";

function comparablePhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00359")) return digits.slice(2);
  return digits.startsWith("0") ? `359${digits.slice(1)}` : digits;
}

// Called inside the import transaction after locking the club row.
export async function reconcileImportedParentPhone(
  tx: ImportTransaction, clubId: string, fullName: string,
  birthDate: Date | null, incoming: string | null,
): Promise<boolean> {
  const matches = await tx.player.findMany({
    where: { clubId, fullName: { equals: fullName, mode: "insensitive" }, birthDate },
    select: { id: true, fullName: true, parentPhone: true }, take: 2,
  });
  if (matches.length > 1) throw new Error("Няколко спортисти със същото име и дата на раждане. Необходима е ръчна проверка.");
  const player = matches[0];
  if (!player) return false;
  if (!incoming) return true;
  if (!player.parentPhone?.trim()) {
    const result = await tx.player.updateMany({
      where: { id: player.id, clubId, parentPhone: player.parentPhone }, data: { parentPhone: incoming },
    });
    if (result.count !== 1) throw new Error("Данните са променени. Опитайте импорта отново.");
  } else if (comparablePhone(player.parentPhone) !== comparablePhone(incoming)) {
    const id = createHash("sha256").update(JSON.stringify([clubId, player.id, comparablePhone(player.parentPhone), comparablePhone(incoming)])).digest("hex");
    await tx.adminNotification.upsert({
      where: { id: `import-phone-${id}` }, update: {},
      create: {
        id: `import-phone-${id}`, clubId, playerId: player.id, type: "myteam_message",
        title: "Различен телефон на родител при импорт",
        body: `При импорт за ${player.fullName} е подаден телефон на родител ${incoming}, различен от записания ${player.parentPhone}. Записаният телефон е запазен.`,
        url: "/admin/members",
      },
    });
  }
  return true;
}
