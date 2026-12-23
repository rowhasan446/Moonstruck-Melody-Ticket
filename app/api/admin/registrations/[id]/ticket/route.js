import { adminRoute } from '@/lib/auth';
import { store } from '@/lib/store';
import { renderPdf, renderTicket } from '@/lib/ticket';

export const maxDuration = 60;
// ?no=2 shows one guest's ticket as an image; without it, the whole order as a PDF.
export const GET = adminRoute(async (req, { params }) => {
  const reg = await store().get((await params).id);
  if (!reg) return new Response('Not found', { status: 404 });
  const url = new URL(req.url), no = url.searchParams.get('no');
  const guest = no && reg.guests.find((g) => g.no === Number(no));
  if (no && !guest) return new Response('Not found', { status: 404 });
  return new Response(guest ? await renderTicket(reg, guest, url.origin) : await renderPdf(reg, url.origin), {
    headers: { 'Content-Type': guest ? 'image/jpeg' : 'application/pdf', 'Cache-Control': 'no-store', 'Content-Disposition': `inline; filename="Moonstruck-Melody-${reg.registrationId}${guest ? `-${guest.no}.jpg` : '.pdf'}"` },
  });
});
