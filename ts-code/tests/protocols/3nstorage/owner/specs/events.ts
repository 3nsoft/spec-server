/*
 Copyright (C) 2017, 2025 - 2026 3NSoft Inc.
 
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
import { SpecDescribe, TestSetup, User, startSession, StorageComponent } from '../test-utils';
import { openSocket } from '../../../../libs-for-tests/ws-utils';
import { sleep } from '../../../../../lib-common/processes/sleep';
import { makeSubscriber } from '../../../../../lib-common/ipc/ws-ipc';
import { wsEventChannel as api, ERR_SC, events } from '../../../../../lib-common/service-api/3nstorage/owner';
import { Obj, saveObj, removeObj }	from '../../../../libs-for-tests/3nstorage';
import { bytesSync as randomBytes } from '../../../../../lib-common/random-node';
import { firstValueFrom, Observable, take, toArray } from 'rxjs';

export const specs: SpecDescribe = {
	description: `is an event emitter`
};

const obj: Obj = {
	objId: 'aaaa',
	version: 1,
	header: randomBytes(100),
	segs: randomBytes(573)
};

specs.definition = (setup: () => TestSetup) => (() => {
	
	let storageServer: StorageComponent;
	let wsUrl: string;
	let user: User;
	let sessionId: string;

	beforeEachAsync(async () => {
		storageServer = setup().storageServer;
		user = setup().user;
		wsUrl = `wss${user.storageOwnerUrl.substring(5)}${api.URL_END}`;
		sessionId = await startSession(user);
	});
	
	itAsync(`requires session to open web socket`, async () => {

		const rep = await openSocket(wsUrl, 'invalid session id');
		expect(rep.status).withContext('status for missing authorized session').toBe(ERR_SC.needAuth);
		
	});
	
	itAsync(`emits event on completion of object has new version (1st version is an object creation event)`, async () => {

		const rep = await openSocket(wsUrl, sessionId);
		expect(rep.status).toBe(api.SC.ok);
		
		const eventSrc = makeSubscriber(rep.data);

		const eventPromise = firstValueFrom((new Observable<events.objChanged.Event>(
			obs => eventSrc.subscribe(events.objChanged.EVENT_NAME, obs))
		).pipe(
			take(2),
			toArray()
		));

		// event source has service ping-ing
		await sleep(5);
		await eventSrc.pingServiceSide();

		// give some time for subscription to occur
		await sleep(5);
		
		// create first version of an object
		await saveObj(user.storageOwnerUrl, sessionId, obj.objId, 1, obj);
		
		// create second version
		await saveObj(user.storageOwnerUrl, sessionId, obj.objId, 2, obj);

		(await eventPromise).forEach((event, index) => {
			expect(typeof event).toBe('object');
			expect(event.objId).withContext(`object change event should identify the object`).toBe(obj.objId);
			expect(event.newVer).withContext(`event provides new object version`).toBe(index+1);
		});

	});

	itAsync(`emits event on object removal, i.e. when current version is removed, even if there may be archived versions present`, async () => {

		const rep = await openSocket(wsUrl, sessionId);
		expect(rep.status).toBe(api.SC.ok);
		
		const eventSrc = makeSubscriber(rep.data);

		const eventPromise = firstValueFrom((new Observable<events.objChanged.Event>(
			obs => eventSrc.subscribe(events.objRemoved.EVENT_NAME, obs))
		).pipe(take(1)));

		// event source has service ping-ing
		await sleep(5);
		await eventSrc.pingServiceSide();

		// give some time for subscription to occur
		await sleep(5);

		const objId ='bbbb';
		
		// create an object
		await saveObj(user.storageOwnerUrl, sessionId, objId, 1, obj);
		
		// create second version
		await removeObj(user.storageOwnerUrl, sessionId, objId);

		const event = await eventPromise;
		expect(typeof event).toBe('object');
		expect(event.objId).withContext(`object removal event should identify the object`).toBe(objId);

	});

});