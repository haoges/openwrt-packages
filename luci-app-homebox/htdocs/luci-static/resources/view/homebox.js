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

var callHomeboxVersion = rpc.declare({
	object: 'file',
	method: 'exec',
	params: [ 'command', 'params', 'env' ]
});

function getHomeboxVersion(result) {
	if (!result || result.code !== 0 || typeof(result.stdout) !== 'string')
		return '未知';

	var output = result.stdout.trim();
	var match = output.match(/(?:^|\\s)v?(\\d+\\.\\d+\\.\\d+(?:[-+][0-9A-Za-z.-]+)?)(?:\\s|$)/);

	return match ? match[1] : '未知';
}

function getRunningState(service) {
	if (!service)
		return '未知';

	if (service.running === true)
		return '运行中';

	if (service.running === false)
		return '已停止';

	var instances = service.instances;
	if (instances && typeof(instances) === 'object') {
		var names = Object.keys(instances);

		for (var i = 0; i < names.length; i++) {
			if (instances[names[i]] && instances[names[i]].running === true)
				return '运行中';
		}

		if (names.length > 0)
			return '已停止';
	}

	return '未知';
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('homebox'),
			callServiceList('homebox').catch(function() {
				return {};
			}),
			callHomeboxVersion('/usr/bin/homebox', [ '--version' ], {}).catch(function() {
				return null;
			})
		]);
	},

	render: function(data) {
		var m, s, o;
		var services = data[1] || {};
		var service = services.homebox || null;
		var version = getHomeboxVersion(data[2]);

		m = new form.Map('homebox', 'Homebox 网络测速', '管理 Homebox 局域网测速服务。修改配置后请点击页面底部的“保存并应用”。');
		m.description = 'Homebox 服务监听在下方配置的 TCP 端口。';

		s = m.section(form.NamedSection, 'main', 'homebox', '服务设置');
		s.addremove = false;

		o = s.option(form.DummyValue, '_version', 'Homebox 版本');
		o.cfgvalue = function() {
			return version;
		};

		o = s.option(form.DummyValue, '_status', '服务状态');
		o.cfgvalue = function() {
			if (uci.get('homebox', 'main', 'enabled') !== '1')
				return '未启用';

			return getRunningState(service);
		};

		o = s.option(form.Flag, 'enabled', '启用服务');
		o.rmempty = false;
		o.default = '0';

		o = s.option(form.Value, 'port', '监听端口');
		o.datatype = 'port';
		o.default = '3300';
		o.rmempty = false;
		o.description = 'Homebox 网页服务使用的 TCP 端口，有效范围：1–65535。';

		o = s.option(form.Button, '_open', '网页管理界面');
		o.inputtitle = '打开 Homebox';
		o.inputstyle = 'apply';
		o.description = '使用路由器当前访问地址和已保存的端口打开 Homebox。修改端口后请先保存并应用配置。';
		o.onclick = function() {
			var port = uci.get('homebox', 'main', 'port') || '3300';
			var host = window.location.hostname;
			var displayHost = host.charAt(0) === '[' ? host : (host.indexOf(':') !== -1 ? '[' + host + ']' : host);

			if (!/^[0-9]+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
				ui.addNotification(null, E('p', '请先保存有效端口（1–65535）。'));
				return;
			}

			window.open('http://' + displayHost + ':' + port + '/', '_blank', 'noopener,noreferrer');
		};

		return m.render();
	}
});
