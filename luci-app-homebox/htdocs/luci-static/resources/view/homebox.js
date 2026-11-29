'use strict';
'require view';
'require form';
'require uci';
'require rpc';
'require ui';

var callServiceList = rpc.declare({
	object: 'service',
	method: 'list',
	params: [ 'name' ],
	expect: { '': {} }
});

function getRunningState(service) {
	if (!service)
		return _('Unknown');

	if (service.running === true)
		return _('Running');

	if (service.running === false)
		return _('Stopped');

	var instances = service.instances;
	if (instances && typeof(instances) === 'object') {
		var names = Object.keys(instances);

		for (var i = 0; i < names.length; i++) {
			if (instances[names[i]] && instances[names[i]].running === true)
				return _('Running');
		}

		if (names.length > 0)
			return _('Stopped');
	}

	return _('Unknown');
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('homebox'),
			callServiceList('homebox').catch(function() {
				return {};
			})
		]);
	},

	render: function(data) {
		var m, s, o;
		var services = data[1] || {};
		var service = services.homebox || null;

		m = new form.Map('homebox', _('Homebox'), _('Manage the Homebox speed test service.'));
		m.description = _('Save the settings before opening the Homebox web interface. The service listens on the configured TCP port.');

		s = m.section(form.NamedSection, 'main', 'homebox', _('Service settings'));
		s.addremove = false;

		o = s.option(form.DummyValue, '_status', _('Service status'));
		o.cfgvalue = function() {
			if (uci.get('homebox', 'main', 'enabled') !== '1')
				return _('Disabled');

			return getRunningState(service);
		};

		o = s.option(form.Flag, 'enabled', _('Enable service'));
		o.rmempty = false;
		o.default = '0';

		o = s.option(form.Value, 'port', _('Listen port'));
		o.datatype = 'port';
		o.default = '3300';
		o.rmempty = false;
		o.description = _('TCP port used by Homebox. Valid range: 1–65535.');

		o = s.option(form.Button, '_open', _('Web interface'));
		o.inputtitle = _('Open Homebox');
		o.inputstyle = 'apply';
		o.description = _('Open the web interface using the saved port. Apply the configuration first after changing the port.');
		o.onclick = function() {
			var port = uci.get('homebox', 'main', 'port') || '3300';
			var host = window.location.hostname;
			var displayHost = host.charAt(0) === '[' ? host : (host.indexOf(':') !== -1 ? '[' + host + ']' : host);

			if (!/^[0-9]+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
				ui.addNotification(null, E('p', _('Please save a valid port (1–65535) first.')));
				return;
			}

			window.open('http://' + displayHost + ':' + port + '/', '_blank', 'noopener,noreferrer');
		};

		return m.render();
	}
});