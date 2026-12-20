/**
 * 回归测试夹具：挂载 AppSidebar，并额外挂载 SidebarTrigger 用于切换折叠状态。
 * 真实布局里触发按钮在标题栏，夹具带上它只为覆盖折叠交互。
 */
import { mount, View } from "nsh";

import { AppSidebar, SidebarTrigger } from "./index";

mount(() => (
    <View style={{ width: "100%", height: "100%", flexDirection: "column" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 8 }}>
            <SidebarTrigger />
        </View>
        <View style={{ flex: 1, flexDirection: "row" }}>
            <AppSidebar />
        </View>
    </View>
));
