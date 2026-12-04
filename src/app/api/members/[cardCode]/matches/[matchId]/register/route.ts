import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { changeCompetitionRegistration } from "@/lib/competitionRegistration";
import { hasTrustedOrigin } from "@/lib/requestOrigin";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ cardCode: string; matchId: string }> };
async function change(request: NextRequest, { params }: Context, register: boolean) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Невалиден източник." }, { status: 403 });
  const { cardCode, matchId } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(matchId)) return NextResponse.json({ error: "Невалидно състезание." }, { status: 400 });
  const card = await prisma.card.findFirst({ where: { cardCode: cardCode.trim().toUpperCase(), isActive: true, player: { isActive: true } }, select: { player: { select: { id: true, clubId: true } } } });
  if (!card?.player) return NextResponse.json({ error: "Участникът не е намерен." }, { status: 404 });
  const result = await changeCompetitionRegistration({ clubId: card.player.clubId, playerId: card.player.id, matchId, register });
  return result ? NextResponse.json({ success: true, ...result }) : NextResponse.json({ error: "Състезанието не е достъпно за записване." }, { status: 404 });
}
export const POST = (request: NextRequest, context: Context) => change(request, context, true);
export const DELETE = (request: NextRequest, context: Context) => change(request, context, false);
