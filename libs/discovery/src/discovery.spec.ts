import { describe, expect, it } from 'vitest';
import { InMemoryServiceRegistry, StaticServiceRegistry } from './drivers';
import { ServiceResolver } from './service-resolver';

describe('découverte de services', () => {
  it('lit les adresses fixées par variables d\u2019environnement, plusieurs instances possibles', async () => {
    const r = new StaticServiceRegistry({ SERVICES_AUTH_URL: 'http://a:1/, http://b:2' });
    expect((await r.instances('auth')).map((i) => i.url)).toEqual(['http://a:1', 'http://b:2']);
    expect(await r.instances('farms')).toEqual([]);
    expect(await r.services()).toEqual(['auth']);
  });

  it('répartit en tourniquet, évite les instances exclues, échoue proprement sans instance', async () => {
    const reg = new InMemoryServiceRegistry();
    await reg.register({ id: 'a1', name: 'auth', url: 'http://a1' });
    await reg.register({ id: 'a2', name: 'auth', url: 'http://a2' });
    const res = new ServiceResolver(reg, 0);
    const seen = [await res.resolve('auth'), await res.resolve('auth'), await res.resolve('auth')].map((i) => i.id);
    expect(new Set(seen)).toEqual(new Set(['a1', 'a2']));
    expect((await res.resolve('auth', ['a1'])).id).toBe('a2');
    await expect(res.resolve('farms')).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  });

  it('un service arrêté (retiré du registre) disparaît', async () => {
    const reg = new InMemoryServiceRegistry();
    const i = { id: 'a1', name: 'auth', url: 'http://a1' };
    await reg.register(i); await reg.deregister(i);
    expect(await reg.instances('auth')).toEqual([]);
  });
});
