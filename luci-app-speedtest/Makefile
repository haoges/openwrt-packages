include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-speedtest
PKG_VERSION:=1.0.0
PKG_RELEASE:=1

PKG_LICENSE:=MIT
PKG_MAINTAINER:=haoges
PKGARCH:=all

include $(INCLUDE_DIR)/package.mk

define Package/$(PKG_NAME)
  SECTION:=luci
  CATEGORY:=LuCI
  SUBMENU:=3. Applications
  TITLE:=LuCI Support for Ookla Speedtest
  DEPENDS:=+luci-base +rpcd-mod-ucode +speedtest
endef

define Package/$(PKG_NAME)/description
  LuCI interface for Ookla Speedtest CLI with automatic or custom server selection.
endef

define Build/Configure
endef

define Build/Compile
endef

define Package/$(PKG_NAME)/install
	$(INSTALL_DIR) $(1)/www/luci-static/resources/view/speedtest
	$(INSTALL_DATA) ./htdocs/luci-static/resources/view/speedtest/overview.js $(1)/www/luci-static/resources/view/speedtest/overview.js

	$(INSTALL_DIR) $(1)/usr/share/luci/menu.d
	$(INSTALL_DATA) ./root/usr/share/luci/menu.d/luci-app-speedtest.json $(1)/usr/share/luci/menu.d/luci-app-speedtest.json

	$(INSTALL_DIR) $(1)/usr/share/rpcd/acl.d
	$(INSTALL_DATA) ./root/usr/share/rpcd/acl.d/luci-app-speedtest.json $(1)/usr/share/rpcd/acl.d/luci-app-speedtest.json

	$(INSTALL_DIR) $(1)/usr/share/rpcd/ucode
	$(INSTALL_DATA) ./root/usr/share/rpcd/ucode/luci.speedtest.uc $(1)/usr/share/rpcd/ucode/luci.speedtest.uc
endef

$(eval $(call BuildPackage,$(PKG_NAME)))
