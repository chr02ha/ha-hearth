import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	createConnection,
	ERR_INVALID_AUTH_CALLBACK,
	ERR_CANNOT_CONNECT,
	ERR_INVALID_AUTH,
	ERR_INVALID_HTTPS_TO_HTTP,
	type Connection
} from 'home-assistant-js-websocket';
import {
	authentication,
	authorizedFetch,
	automationEvents,
	connected,
	connection,
	connectionError,
	failedAttempts,
	health,
	persistentNotifications,
	startConnection,
	stopConnection,
	subscribeHearthEvents,
	tokenNeeded
} from './connection';

vi.mock('home-assistant-js-websocket', async (importOriginal) => ({
	...(await importOriginal<typeof import('home-assistant-js-websocket')>()),
	createConnection: vi.fn(),
	subscribeEntities: vi.fn(),
	subscribeConfig: vi.fn(),
	subscribeServices: vi.fn()
}));

const windowParent = window.parent;

afterEach(() => {
	stopConnection();
	vi.useRealTimers();
	vi.clearAllMocks();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	Object.defineProperty(window, 'parent', { value: windowParent, configurable: true });
	localStorage.clear();
	tokenNeeded.set(false);
	connectionError.set(undefined);
	failedAttempts.set(0);
});

describe('authentication', () => {
	it('keeps the caller retrying when the Home Assistant URL is missing', async () => {
		health.set('connected');
		await expect(authentication({})).rejects.toThrow('Home Assistant URL is not configured');
		expect(get(health)).toBe('lost');
		expect(get(connected)).toBe(false);
	});

	it('keeps a successful socket alive until its owner stops it', async () => {
		vi.useFakeTimers();
		const close = vi.fn();
		const socket = {
			close,
			addEventListener: vi.fn(),
			subscribeMessage: vi.fn(async () => async () => {})
		} as unknown as Connection;
		vi.mocked(createConnection).mockResolvedValue(socket);
		startConnection({ hassUrl: 'http://localhost:8123', token: 'test' });
		await vi.advanceTimersByTimeAsync(10_000);
		expect(createConnection).toHaveBeenCalledOnce();
		expect(get(connection)).toBe(socket);
		expect(close).not.toHaveBeenCalled();
		stopConnection();
		expect(close).toHaveBeenCalledOnce();
		expect(get(connection)).toBeUndefined();
		expect(get(connected)).toBe(false);
	});
});

describe('tokenNeeded', () => {
	const socket = {
		close: vi.fn(),
		addEventListener: vi.fn(),
		subscribeMessage: vi.fn(async () => async () => {})
	} as unknown as Connection;

	it('is set in the companion app without a configured token', async () => {
		vi.stubGlobal('navigator', { userAgent: 'Home Assistant/2026.9 (io.robbie.HomeAssistant)' });
		await expect(authentication({ hassUrl: 'http://localhost:8123' })).rejects.toThrow(
			'A long-lived access token is required'
		);
		expect(get(tokenNeeded)).toBe(true);
	});

	it('is set when Home Assistant rejects the configured token', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(createConnection).mockRejectedValue(ERR_INVALID_AUTH);
		await expect(
			authentication({ hassUrl: 'http://localhost:8123', token: 'revoked' })
		).rejects.toBe(ERR_INVALID_AUTH);
		expect(get(tokenNeeded)).toBe(true);
	});

	it('stays unset when the socket cannot connect with a configured token', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(createConnection).mockRejectedValue(ERR_CANNOT_CONNECT);
		await expect(authentication({ hassUrl: 'http://localhost:8123', token: 'test' })).rejects.toBe(
			ERR_CANNOT_CONNECT
		);
		expect(get(tokenNeeded)).toBe(false);
	});

	it('stays unset in a browser that authenticates through OAuth', async () => {
		const navigation = { href: '' };
		vi.stubGlobal('document', { location: navigation });
		void authentication({ hassUrl: 'http://localhost:8123' });
		await vi.waitFor(() => expect(navigation.href).not.toBe(''));
		expect(get(tokenNeeded)).toBe(false);
	});

	it('clears once a connection succeeds', async () => {
		tokenNeeded.set(true);
		vi.mocked(createConnection).mockResolvedValue(socket);
		await authentication({ hassUrl: 'http://localhost:8123', token: 'new' });
		expect(get(tokenNeeded)).toBe(false);
	});
});

describe('connectionError', () => {
	const socket = {
		close: vi.fn(),
		addEventListener: vi.fn(),
		subscribeMessage: vi.fn(async () => async () => {})
	} as unknown as Connection;

	it.each([
		[ERR_CANNOT_CONNECT, 'cannot_connect'],
		[ERR_INVALID_HTTPS_TO_HTTP, 'https_to_http'],
		[ERR_INVALID_AUTH, 'invalid_auth'],
		[new Error('socket exploded'), 'unknown']
	])('names the cause of failure %s', async (failure, code) => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(createConnection).mockRejectedValue(failure);
		await expect(authentication({ hassUrl: 'http://localhost:8123', token: 'test' })).rejects.toBe(
			failure
		);
		expect(get(connectionError)).toBe(code);
	});

	it('reports the HA app iframe waiting for its panel session', async () => {
		Object.defineProperty(window, 'parent', { configurable: true, value: {} });
		await expect(authentication({ hassUrl: '/' })).rejects.toThrow();
		expect(get(connectionError)).toBe('panel_auth');
	});

	it('counts failed attempts and clears both once a retry connects', async () => {
		vi.useFakeTimers();
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(createConnection)
			.mockRejectedValueOnce(ERR_CANNOT_CONNECT)
			.mockRejectedValueOnce(ERR_CANNOT_CONNECT)
			.mockResolvedValue(socket);
		startConnection({ hassUrl: 'http://localhost:8123', token: 'test' });
		await vi.advanceTimersByTimeAsync(3001);
		expect(get(failedAttempts)).toBe(2);
		expect(get(connectionError)).toBe('cannot_connect');
		await vi.advanceTimersByTimeAsync(3000);
		expect(get(connected)).toBe(true);
		expect(get(failedAttempts)).toBe(0);
		expect(get(connectionError)).toBeUndefined();
	});

	it('starts a new run with a clean slate', async () => {
		vi.useFakeTimers();
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(createConnection).mockRejectedValue(ERR_INVALID_AUTH);
		startConnection({ hassUrl: 'http://localhost:8123', token: 'old' });
		await vi.advanceTimersByTimeAsync(0);
		expect(get(connectionError)).toBe('invalid_auth');
		expect(get(failedAttempts)).toBe(1);
		vi.mocked(createConnection).mockReturnValue(new Promise(() => {}));
		startConnection({ hassUrl: 'http://localhost:8123', token: 'new' });
		expect(get(connectionError)).toBeUndefined();
		expect(get(failedAttempts)).toBe(0);
	});
});

describe('Ingress authentication', () => {
	beforeEach(() => {
		vi.stubGlobal(
			'location',
			new URL(
				'https://example.ui.nabu.casa/api/hassio_ingress/session/?room=living&theme=amber&menu=false#panel'
			)
		);
		vi.mocked(createConnection).mockResolvedValue({
			close: vi.fn(),
			addEventListener: vi.fn(),
			subscribeMessage: vi.fn(async () => async () => {})
		} as unknown as Connection);
	});

	it('redirects to HTTPS OAuth and retains the Ingress callback path, ignoring internal cached tokens', async () => {
		localStorage.hearthTokens = JSON.stringify({
			hassUrl: 'http://homeassistant.local:8123',
			access_token: 'old',
			expires: Date.now() + 60000
		});
		const navigation = { href: '' };
		vi.stubGlobal('document', { location: navigation });
		// getAuth intentionally never resolves after navigating away.
		void authentication({ hassUrl: '/' });
		await vi.waitFor(() => expect(navigation.href).not.toBe(''));
		const authorize = new URL(navigation.href);
		expect(authorize.origin + authorize.pathname).toBe(
			'https://example.ui.nabu.casa/auth/authorize'
		);
		expect(authorize.searchParams.get('redirect_uri')).toBe(
			'https://example.ui.nabu.casa/api/hassio_ingress/session/?auth_callback=1'
		);
		expect(JSON.parse(atob(authorize.searchParams.get('state')!)).hassUrl).toBe(
			'https://example.ui.nabu.casa'
		);
		expect(createConnection).not.toHaveBeenCalled();
	});

	it('exchanges the callback code over HTTPS and connects over WSS', async () => {
		const callback = new URL(location.href);
		callback.searchParams.set('auth_callback', '1');
		callback.searchParams.set('code', 'test-code');
		callback.searchParams.set(
			'state',
			btoa(JSON.stringify({ hassUrl: callback.origin, clientId: callback.origin + '/' }))
		);
		vi.stubGlobal('location', callback);
		vi.spyOn(history, 'replaceState').mockImplementation((_state, _title, url) => {
			vi.stubGlobal('location', new URL(String(url), location.origin));
		});
		const fetch = vi
			.fn()
			.mockResolvedValue(
				new Response(
					JSON.stringify({ access_token: 'access', refresh_token: 'refresh', expires_in: 1800 })
				)
			);
		vi.stubGlobal('fetch', fetch);
		await authentication({ hassUrl: '/' });
		expect(location.search + location.hash).toBe('?room=living&theme=amber&menu=false#panel');
		expect(fetch).toHaveBeenCalledWith(
			'https://example.ui.nabu.casa/auth/token',
			expect.objectContaining({ method: 'POST' })
		);
		expect(vi.mocked(createConnection).mock.calls[0][0]?.auth?.wsUrl).toBe(
			'wss://example.ui.nabu.casa/api/websocket'
		);
	});

	it('rejects a stale internal OAuth callback before attempting an HTTP token exchange', async () => {
		const callback = new URL(location.href);
		callback.searchParams.set('auth_callback', '1');
		callback.searchParams.set('code', 'test-code');
		callback.searchParams.set(
			'state',
			btoa(
				JSON.stringify({
					hassUrl: 'http://homeassistant.local:8123',
					clientId: callback.origin + '/'
				})
			)
		);
		vi.stubGlobal('location', callback);
		vi.spyOn(history, 'replaceState').mockImplementation((_state, _title, url) => {
			vi.stubGlobal('location', new URL(String(url), location.origin));
		});
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetch = vi.fn();
		vi.stubGlobal('fetch', fetch);
		await expect(authentication({ hassUrl: '/' })).rejects.toBe(ERR_INVALID_AUTH_CALLBACK);
		expect(fetch).not.toHaveBeenCalled();
		expect(location.pathname + location.search + location.hash).toBe(
			'/api/hassio_ingress/session/?room=living&theme=amber&menu=false#panel'
		);
	});

	it('retries a failed socket using saved tokens without redeeming the consumed code again', async () => {
		vi.useFakeTimers();
		const callback = new URL(location.href);
		callback.searchParams.set('auth_callback', '1');
		callback.searchParams.set('code', 'one-time-code');
		callback.searchParams.set(
			'state',
			btoa(JSON.stringify({ hassUrl: callback.origin, clientId: callback.origin + '/' }))
		);
		vi.stubGlobal('location', callback);
		vi.spyOn(history, 'replaceState').mockImplementation((_state, _title, url) => {
			vi.stubGlobal('location', new URL(String(url), location.origin));
		});
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetch = vi
			.fn()
			.mockResolvedValue(
				new Response(
					JSON.stringify({ access_token: 'access', refresh_token: 'refresh', expires_in: 1800 })
				)
			);
		vi.stubGlobal('fetch', fetch);
		vi.mocked(createConnection).mockRejectedValueOnce(ERR_CANNOT_CONNECT);
		startConnection({ hassUrl: '/' });
		await vi.advanceTimersByTimeAsync(3001);
		expect(fetch).toHaveBeenCalledOnce();
		expect(createConnection).toHaveBeenCalledTimes(2);
		expect(get(connected)).toBe(true);
		expect(location.search + location.hash).toBe('?room=living&theme=amber&menu=false#panel');
	});

	it('removes an invalid code and restarts authorization on retry with a clean Ingress callback path', async () => {
		vi.useFakeTimers();
		const callback = new URL(location.href);
		callback.searchParams.set('auth_callback', '1');
		callback.searchParams.set('code', 'expired-code');
		callback.searchParams.set(
			'state',
			btoa(JSON.stringify({ hassUrl: callback.origin, clientId: callback.origin + '/' }))
		);
		vi.stubGlobal('location', callback);
		vi.spyOn(history, 'replaceState').mockImplementation((_state, _title, url) => {
			vi.stubGlobal('location', new URL(String(url), location.origin));
		});
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 400 }));
		vi.stubGlobal('fetch', fetch);
		localStorage.hearthTokens = JSON.stringify({ access_token: 'stale' });
		await expect(authentication({ hassUrl: '/' })).rejects.toBe(ERR_INVALID_AUTH);
		expect(localStorage.hearthTokens).toBeUndefined();
		expect(location.search + location.hash).toBe('?room=living&theme=amber&menu=false#panel');
		const navigation = { href: '' };
		vi.stubGlobal('document', { location: navigation });
		startConnection({ hassUrl: '/' });
		await vi.advanceTimersByTimeAsync(3001);
		expect(fetch).toHaveBeenCalledOnce();
		const redirect = new URL(new URL(navigation.href).searchParams.get('redirect_uri')!);
		expect(redirect.pathname).toBe('/api/hassio_ingress/session/');
		expect([...redirect.searchParams.keys()]).toEqual(['auth_callback']);
		expect(redirect.searchParams.has('code')).toBe(false);
		expect(createConnection).not.toHaveBeenCalled();
	});

	it('uses the parent Home Assistant panel token when embedded as an app', async () => {
		vi.mocked(createConnection).mockResolvedValue({
			close: vi.fn(),
			addEventListener: vi.fn(),
			subscribeMessage: vi.fn(async () => async () => {})
		} as unknown as Connection);
		Object.defineProperty(window, 'parent', {
			configurable: true,
			value: {
				hassConnection: Promise.resolve({
					auth: { data: { access_token: 'panel-token' } }
				})
			}
		});
		const navigation = { href: '' };
		vi.stubGlobal('document', { location: navigation });
		await authentication({ hassUrl: '/' });
		expect(navigation.href).toBe('');
		expect(vi.mocked(createConnection).mock.calls[0][0]?.auth?.data?.access_token).toBe(
			'panel-token'
		);
	});

	it('does not start OAuth inside a Home Assistant app iframe', async () => {
		Object.defineProperty(window, 'parent', {
			configurable: true,
			value: {}
		});
		const navigation = { href: '' };
		vi.stubGlobal('document', { location: navigation });
		await expect(authentication({ hassUrl: '/' })).rejects.toThrow(
			'Waiting for Home Assistant panel authentication'
		);
		expect(navigation.href).toBe('');
		expect(createConnection).not.toHaveBeenCalled();
	});

	it.each([
		['https://example.ui.nabu.casa', '/', 'wss://example.ui.nabu.casa/api/websocket'],
		['http://homeassistant.local:8123', '/', 'ws://homeassistant.local:8123/api/websocket'],
		['https://hearth.example.com', 'https://ha.example.com/', 'wss://ha.example.com/api/websocket']
	])(
		'uses the correct WebSocket URL for token authentication from %s',
		async (origin, hassUrl, wsUrl) => {
			vi.stubGlobal('location', new URL(origin + '/api/hassio_ingress/session/'));
			await authentication({ hassUrl, token: 'test' });
			expect(vi.mocked(createConnection).mock.calls[0][0]?.auth?.wsUrl).toBe(wsUrl);
		}
	);
});

describe('authorizedFetch', () => {
	beforeEach(() => {
		vi.mocked(createConnection).mockImplementation(
			async (options) =>
				({
					close: vi.fn(),
					addEventListener: vi.fn(),
					subscribeMessage: vi.fn(async () => async () => {}),
					options
				}) as unknown as Connection
		);
	});

	/** The bearer token one write would be signed with. */
	async function signature() {
		const fetch = vi.fn(async () => new Response('{}'));
		vi.stubGlobal('fetch', fetch);
		await authorizedFetch('/_api/save_config', { method: 'POST' });
		const init = (fetch.mock.calls[0] as unknown[])[1] as RequestInit;
		return new Headers(init.headers).get('Authorization');
	}

	function panel(session: object) {
		Object.defineProperty(window, 'parent', {
			configurable: true,
			value: { hassConnection: Promise.resolve({ auth: session }) }
		});
	}

	it('follows the panel session after its first access token expired', async () => {
		const parent = {
			data: { access_token: 'first' },
			expired: false,
			refreshAccessToken: vi.fn(async () => {
				parent.data.access_token = 'renewed';
				parent.expired = false;
			})
		};
		panel(parent);
		await authentication({ hassUrl: '/' });
		expect(await signature()).toBe('Bearer first');
		// the panel renewed it on its own
		parent.data.access_token = 'second';
		expect(await signature()).toBe('Bearer second');
		// expired, and the panel has not renewed it yet
		parent.expired = true;
		expect(await signature()).toBe('Bearer renewed');
		expect(parent.refreshAccessToken).toHaveBeenCalledOnce();
		const auth = vi.mocked(createConnection).mock.calls[0][0]!.auth!;
		expect(auth.accessToken).toBe('renewed');
	});

	it('signs with the stored token when the browser has no session of its own', async () => {
		await authentication({ hassUrl: 'http://localhost:8123', token: 'screen' });
		expect(await signature()).toBe('Bearer screen');
	});

	it('signs with the panel session rather than a stored token', async () => {
		panel({ data: { access_token: 'administrator' } });
		await authentication({ hassUrl: 'http://localhost:8123', token: 'screen' });
		expect(vi.mocked(createConnection).mock.calls[0][0]?.auth?.accessToken).toBe('screen');
		expect(await signature()).toBe('Bearer administrator');
	});

	it('signs with an earlier OAuth sign-in rather than a stored token', async () => {
		localStorage.hearthTokens = JSON.stringify({
			hassUrl: 'http://localhost:8123',
			clientId: 'http://localhost:5173/',
			access_token: 'signed-in',
			refresh_token: 'refresh',
			expires: Date.now() + 60_000,
			expires_in: 1800
		});
		await authentication({ hassUrl: 'http://localhost:8123', token: 'screen' });
		expect(await signature()).toBe('Bearer signed-in');
	});

	it('falls back to the stored token when the session cannot be renewed', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		panel({
			data: { access_token: 'stale' },
			expired: true,
			refreshAccessToken: async () => {
				throw ERR_INVALID_AUTH;
			}
		});
		await authentication({ hassUrl: 'http://localhost:8123', token: 'screen' });
		expect(await signature()).toBe('Bearer screen');
	});
});

describe('subscriptions', () => {
	const REFUSED = { code: 'unauthorized', message: 'Unauthorized' };
	type Deferred = {
		resolve: (unsubscribe: () => Promise<void>) => void;
		reject: (error: unknown) => void;
	};
	type Outcome = 'ok' | typeof REFUSED | Error;

	/** A socket whose subscriptions settle as told, per message type and in call order. */
	function fakeSocket(outcomes: Record<string, Outcome[]>) {
		const listeners: Record<string, () => void> = {};
		const sent: string[] = [];
		const callbacks: Record<string, ((message: unknown) => void)[]> = {};
		const socket = {
			close: vi.fn(),
			addEventListener: vi.fn((name: string, listener: () => void) => {
				listeners[name] = listener;
			}),
			subscribeMessage: vi.fn(
				async (callback: (message: unknown) => void, message: { type: string }) => {
					sent.push(message.type);
					(callbacks[message.type] ??= []).push(callback);
					const outcome = outcomes[message.type]?.shift() ?? 'ok';
					if (outcome !== 'ok') throw outcome;
					return async () => {};
				}
			)
		} as unknown as Connection;
		return { socket, sent, callbacks, fire: (name: string) => listeners[name]() };
	}

	async function connect(outcomes: Record<string, Outcome[]>) {
		const fake = fakeSocket(outcomes);
		vi.mocked(createConnection).mockResolvedValue(fake.socket);
		await authentication({ hassUrl: 'http://localhost:8123', token: 'test' });
		await Promise.resolve();
		return fake;
	}

	const settle = () => new Promise((resolve) => setTimeout(resolve));

	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.spyOn(console, 'info').mockImplementation(() => {});
		vi.spyOn(console, 'debug').mockImplementation(() => {});
	});

	it('counts a degraded socket as connected', () => {
		health.set('degraded');
		expect(get(connected)).toBe(true);
		health.set('lost');
		expect(get(connected)).toBe(false);
		health.set('booting');
		expect(get(connected)).toBe(false);
	});

	it('reports automation events as live for an administrator', async () => {
		await connect({});
		await settle();
		expect(get(health)).toBe('connected');
		expect(get(automationEvents)).toBe('live');
	});

	it('stays connected when Home Assistant refuses HEARTH events to a regular user', async () => {
		await connect({ subscribe_trigger: [REFUSED] });
		await settle();
		expect(get(health)).toBe('connected');
		expect(get(automationEvents)).toBe('refused');
		expect(console.error).not.toHaveBeenCalled();
	});

	it('degrades when the HEARTH subscription fails for another reason', async () => {
		await connect({ subscribe_trigger: [new Error('boom')] });
		await settle();
		expect(get(health)).toBe('degraded');
		expect(get(automationEvents)).toBe('pending');
	});

	it('degrades on a failed notification subscription even when events are refused', async () => {
		await connect({
			subscribe_trigger: [REFUSED],
			'persistent_notification/subscribe': [new Error('boom')]
		});
		await settle();
		expect(get(health)).toBe('degraded');
		expect(get(automationEvents)).toBe('refused');
	});

	it('asks again after a reconnect and follows the new answer', async () => {
		const fake = await connect({ subscribe_trigger: ['ok', REFUSED, 'ok'] });
		await settle();
		expect(get(automationEvents)).toBe('live');

		fake.fire('disconnected');
		expect(get(health)).toBe('lost');
		expect(get(automationEvents)).toBe('pending');
		fake.fire('ready');
		await settle();
		expect(get(health)).toBe('connected');
		expect(get(automationEvents)).toBe('refused');

		fake.fire('disconnected');
		fake.fire('ready');
		await settle();
		expect(get(automationEvents)).toBe('live');
		expect(fake.sent.filter((type) => type === 'subscribe_trigger')).toHaveLength(3);
		expect(fake.sent.filter((type) => type === 'persistent_notification/subscribe')).toHaveLength(
			3
		);
	});

	it('recovers from a failed subscription on the next reconnect', async () => {
		const fake = await connect({ 'persistent_notification/subscribe': [new Error('boom')] });
		await settle();
		expect(get(health)).toBe('degraded');
		fake.fire('disconnected');
		fake.fire('ready');
		await settle();
		expect(get(health)).toBe('connected');
	});

	it('leaves the subscriptions to Hearth, not to the library', async () => {
		const fake = await connect({});
		for (const call of vi.mocked(fake.socket.subscribeMessage).mock.calls) {
			expect(call[2]).toEqual({ resubscribe: false });
		}
	});

	it.each([
		['a refusal', (answer: Deferred) => answer.reject(REFUSED)],
		['an acceptance', (answer: Deferred) => answer.resolve(async () => {})]
	])('ignores %s that arrives after the connection was stopped', async (_name, answer) => {
		const fake = fakeSocket({});
		const answers: Record<string, Deferred> = {};
		vi.mocked(fake.socket.subscribeMessage).mockImplementation(
			(_callback: unknown, message: { type: string }) =>
				new Promise((resolve, reject) => (answers[message.type] = { resolve, reject }))
		);
		vi.mocked(createConnection).mockResolvedValue(fake.socket);
		await authentication({ hassUrl: 'http://localhost:8123', token: 'test' });
		stopConnection();
		answer(answers.subscribe_trigger);
		await settle();
		expect(get(automationEvents)).toBe('pending');
	});

	it('drops events and notifications that still arrive for an earlier socket', async () => {
		const fake = await connect({});
		const listener = vi.fn();
		const unsubscribe = subscribeHearthEvents(listener);
		const hearthEvent = { variables: { trigger: { event: { data: { action: 'wake' } } } } };
		const notification = { type: 'current', notifications: { stale: { title: 'Stale' } } };
		persistentNotifications.set({});

		fake.fire('disconnected');
		fake.fire('ready');
		fake.callbacks.subscribe_trigger[0](hearthEvent);
		fake.callbacks['persistent_notification/subscribe'][0](notification);
		expect(listener).not.toHaveBeenCalled();
		expect(get(persistentNotifications)).toEqual({});

		fake.callbacks.subscribe_trigger[1](hearthEvent);
		expect(listener).toHaveBeenCalledOnce();
		unsubscribe();
	});

	it('ignores an answer from before a drop once the socket is back', async () => {
		const answers: ((error: unknown) => void)[] = [];
		const fake = fakeSocket({});
		vi.mocked(fake.socket.subscribeMessage).mockImplementation(
			(_callback: unknown, message: { type: string }) =>
				message.type === 'subscribe_trigger'
					? new Promise((_resolve, reject) => answers.push(reject))
					: Promise.resolve(async () => {})
		);
		vi.mocked(createConnection).mockResolvedValue(fake.socket);
		await authentication({ hassUrl: 'http://localhost:8123', token: 'test' });
		fake.fire('disconnected');
		fake.fire('ready');
		answers[0](new Error('from the old socket'));
		await settle();
		expect(get(health)).toBe('connected');
		expect(get(automationEvents)).toBe('pending');
	});

	it('forgets the answer when the connection stops', async () => {
		await connect({ subscribe_trigger: [REFUSED] });
		await settle();
		stopConnection();
		expect(get(automationEvents)).toBe('pending');
	});
});
