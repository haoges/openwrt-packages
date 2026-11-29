# luci-app-homebox

LuCI management interface for the Homebox network speed-test service.

## Features

- Enable or disable Homebox at startup.
- Configure the HTTP listening port (1–65535).
- Display the service state when rpcd exposes the process state.
- Open the Homebox web interface using the configured router address.
- Manage the daemon with procd, including automatic respawn and system-log output.
- Uses a named UCI section and a minimal LuCI ACL.

## Requirements

- OpenWrt 25.12.x (APK-based package management).
- The `homebox` package, which provides `/usr/bin/homebox`.
- LuCI with rpcd.

## Installation

Build both packages in the same SDK/feed environment, then install the service and LuCI package:

```sh
apk add homebox luci-app-homebox
```

The LuCI package declares `+homebox` as a dependency, so installing `luci-app-homebox` should pull in the service package from the configured package feed.

## Configuration

The default UCI configuration is:

```uci
config homebox 'main'
	option enabled '0'
	option port '3300'
```

Enable and start the service:

```sh
uci set homebox.main.enabled='1'
uci set homebox.main.port='3300'
uci commit homebox
/etc/init.d/homebox enable
/etc/init.d/homebox restart
```

Disable it:

```sh
uci set homebox.main.enabled='0'
uci commit homebox
/etc/init.d/homebox stop
/etc/init.d/homebox disable
```

View service logs:

```sh
logread -e homebox
```

The web interface is normally available at `http://ROUTER-LAN-IP:3300/`. If the port is changed, save/apply the LuCI configuration before using the Open button.

## Notes

- The daemon is started as `/usr/bin/homebox serve --port PORT`.
- The init script validates the configured port and checks that the executable exists before launching.
- The LuCI status field is best-effort: it reports the state returned by rpcd's `service.list`; if the runtime does not expose a recognizable instance state, it displays `Unknown`.
- The LuCI Open button uses HTTP because the bundled Homebox service is expected to provide its own HTTP listener. Accessing it through a reverse proxy or HTTPS virtual host requires separate proxy/TLS configuration.
- HTTPS DNS encryption, browser security policies, and network firewall rules may affect access from client devices.

## Build

This is a standard LuCI application package:

```sh
make package/luci-app-homebox/compile V=s
```

The package is architecture-independent (`all`); the `homebox` daemon package supplies the architecture-specific executable.
