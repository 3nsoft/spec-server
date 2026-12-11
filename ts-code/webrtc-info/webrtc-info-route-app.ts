/*
 Copyright (C) 2026 3NSoft Inc.
 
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

import * as express from 'express';
import { Configurations } from '../services';
import { webrtcInfo as api } from '../lib-common/service-api/asmail/retrieval';

export function makeWebRTCInfoApp(webrtcInfo: Configurations['webrtcInfo']): express.Application {

	const app = express();

	const { iceServers } = webrtcInfo ?? {};
	const info: api.Reply = { iceServers };

	app.get('/'+api.EXPRESS_URL_END, (req, res) => {
		res.status(api.SC.ok).json(info);
	});

	return app;
}


Object.freeze(exports);