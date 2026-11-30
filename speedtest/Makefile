include $(TOPDIR)/rules.mk

PKG_NAME:=speedtest
PKG_VERSION:=1.2.0
PKG_RELEASE:=1

PKG_SOURCE:=ookla-speedtest-$(PKG_VERSION)-linux-x86_64.tgz
PKG_SOURCE_URL:=https://install.speedtest.net/app/cli/
PKG_HASH:=5690596c54ff9bed63fa3732f818a05dbc2db19ad36ed68f21ca5f64d5cfeeb7

PKG_LICENSE:=Proprietary
PKG_MAINTAINER:=Ookla
PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_VERSION)

include $(INCLUDE_DIR)/package.mk

define Package/$(PKG_NAME)
  SECTION:=net
  CATEGORY:=Network
  SUBMENU:=Speed Test
  TITLE:=Ookla Speedtest CLI
  URL:=https://www.speedtest.net/apps/cli
  DEPENDS:=@(x86_64) +ca-bundle +libstdcpp
endef

define Package/$(PKG_NAME)/description
  Official Ookla Speedtest CLI for measuring internet connection
  performance, including download, upload, latency and packet loss.
endef

define Build/Prepare
	$(INSTALL_DIR) $(PKG_BUILD_DIR)
	$(TAR) -zxf $(DL_DIR)/$(PKG_SOURCE) -C $(PKG_BUILD_DIR)
endef

define Build/Configure
endef

define Build/Compile
endef

define Package/$(PKG_NAME)/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/speedtest $(1)/usr/bin/speedtest

	$(INSTALL_DIR) $(1)/usr/share/man/man5
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/speedtest.5 $(1)/usr/share/man/man5/speedtest.5

	$(INSTALL_DIR) $(1)/usr/share/doc/speedtest
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/speedtest.md $(1)/usr/share/doc/speedtest/speedtest.md
endef

$(eval $(call BuildPackage,$(PKG_NAME)))
