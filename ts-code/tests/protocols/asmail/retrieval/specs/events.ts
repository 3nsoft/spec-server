/*
 Copyright (C) 2017, 2025 3NSoft Inc.
 
 This program is free software: you can redistribute it and/or modify it under
 the terms of the GNU General Public License as published by the Free Software
 Foundation, either version 3 of the License, or (at your option) any later
 version.
 
 This program is distributed in the hope that it will be useful, but
 WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 See the GNU General Public License for more details.
 
 You should have received a copy of the GNU General Public License along with
 this program. If not, see <http://www.gnu.org/licenses/>.
*/

import { beforeEachAsync, itAsync } from '../../../../libs-for-tests/async-jasmine';
import { SpecDescribe, TestSetup, User, msg, ASMailComponent, startSession, sendMsg } from '../test-utils';
import { openSocket } from '../../../../libs-for-tests/ws-utils';
import { sleep } from '../../../../../lib-common/processes/sleep';
import { makeSubscriber } from '../../../../../lib-common/ipc/ws-ipc';
import { msgRecievedCompletely, wsEventChannel as api, ERR_SC } from '../../../../../lib-common/service-api/asmail/retrieval';
import { firstValueFrom, Observable, take } from 'rxjs';
import { base64 } from '../../../../../lib-common/buffer-utils';

export const specs: SpecDescribe = {
	description: `is an event emitter`
};

specs.definition = (setup: () => TestSetup) => (() => {
	
	let asmailServer: ASMailComponent;
	let wsUrl: string;
	let deliveryUrl: string;
	let user1: User;
	let sessionId: string;
	let session2: string;

	beforeEachAsync(async () => {
		asmailServer = setup().asmailServer;
		const retrievalUrl = await asmailServer.getRetrievalUrl();
		wsUrl = `wss${retrievalUrl.substring(5)}${api.URL_END}`;
		deliveryUrl = await asmailServer.getDeliveryUrl();
		user1 = setup().user1;
		sessionId = await startSession(user1, retrievalUrl);
		session2 = await startSession(user1, retrievalUrl);
	});
	
	itAsync(`requires session to open web socket`, async () => {

		let rep = await openSocket(wsUrl, 'invalid session id');
		expect(rep.status).withContext('status for missing authorized session').toBe(ERR_SC.needAuth);
		
	});

	async function openEventSource(sessionId: string) {
		const rep = await openSocket(wsUrl, sessionId);
		expect(rep.status).toBe(api.SC.ok);
		return makeSubscriber(rep.data);
	}

	itAsync(`emits event on completion of message reception`, async () => {

		const eventSources = [
			await openEventSource(sessionId),
			await openEventSource(session2)
		];

		const eventPromises = eventSources.map(eventSrc => firstValueFrom(
			(new Observable<msgRecievedCompletely.Event>(
				obs => eventSrc.subscribe(msgRecievedCompletely.EVENT_NAME, obs)
			)).pipe(take(1))
		));

		await sleep(5);
		await Promise.all(eventSources.map(eventSrc => eventSrc.pingServiceSide()));

		// give some time for subscription to occur
		await sleep(5);

		const msgId = await sendMsg(deliveryUrl, user1.id, msg);

		for (const eventPromise of eventPromises) {
			const event = await eventPromise;
			expect(typeof event).toBe('object');
			expect(event.msgId).withContext(
				`message reception completion event should give a respective message id`
			).toBe(msgId);
			expect(event.meta).withContext(
				`test message's main object is small, and it is expected to be passed in the event`
			).toBeDefined();
			expect(event.mainObjB64).withContext(
				`test message's main object is small, and it is expected to be passed in the event`
			).toBeDefined();
			const { header, segs } = msg.msgObjs[0];
			expect(event.mainObjB64!.h).toBe(base64.pack(header));
			expect(event.mainObjB64!.s).toBe(base64.pack(segs));
		}

	});

});