import { routePartykitRequest } from 'partyserver';
import { DuelRoom } from './duelRoom';
import { Matchmaker } from './matchmaker';

export { DuelRoom, Matchmaker };

interface Env {
  DuelRoom: DurableObjectNamespace<DuelRoom>;
  Matchmaker: DurableObjectNamespace<Matchmaker>;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Upgrade, Connection',
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const res = await routePartykitRequest(request, env);
    if (res) {
      return res;
    }

    return new Response('RICOCHET DUEL PartyServer OK', {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain' },
    });
  },
};
