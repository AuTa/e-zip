/**
 * 原：ArchiveContent.tsx 用 Solid For + Accordion 递归渲染文件树，unziped 高亮来自 store。
 * 现：NSH Each + If/else；高亮由 FileTree.unziped / 是否正在解压决定，路径/名称在 JSX 表达式中读取以保持响应式。
 */
import { Text, View } from "nsh";
import {
    Accordion,
    AccordionHeader,
    AccordionItem,
    AccordionPanel,
    AccordionTrigger,
} from "shadcn-nsh/accordion";

import { type FileTree } from "../../model";
import { colors } from "shadcn-nsh/theme";
import { isNodeUnzipping, nodeIsDir, nodeName, nodePath } from "../../utils";

type ArchiveContentProps = {
    contents: FileTree;
    prefix?: string;
    /** 当前正在解压的文件名（最后一段路径），来自 FileStore.unzippingFile。 */
    unzippingFile?: string;
    /** 压缩包是否正在解压（unzipStatus === "Running"）。 */
    running?: boolean;
};

export function ArchiveContent(props: ArchiveContentProps) {
    // 解压中（蓝）> 已解压完成（紫）> 普通（ink）。
    const color = (contents: FileTree) => {
        if (isNodeUnzipping(contents, props.unzippingFile ?? "", props.running ?? false)) {
            return colors.primary;
        }
        return contents.unziped ? colors.primaryInk : colors.foreground;
    };
    const childProps = (child: FileTree) => ({
        contents: child,
        prefix: nodePath(props.contents, props.prefix),
        unzippingFile: props.unzippingFile,
        running: props.running,
    });

    return (
        <If
            when={props.contents.children.length === 0}
            else={
                <AccordionItem value={nodePath(props.contents, props.prefix)}>
                    <AccordionHeader>
                        <AccordionTrigger>
                            <Text
                                style={{
                                    fontSize: 13,
                                    color: color(props.contents),
                                }}
                            >
                                {`📁 ${nodeName(props.contents.value)}`}
                            </Text>
                        </AccordionTrigger>
                    </AccordionHeader>
                    <AccordionPanel>
                        <Accordion multiple>
                            {/* 用路径做 key：树节点对象因不可变更新而替换时仍复用组件，展开状态不丢。 */}
                            <Each
                                of={props.contents.children}
                                key={(child) =>
                                    nodePath(child, nodePath(props.contents, props.prefix))
                                }
                            >
                                {(child) => (
                                    <ArchiveContent {...childProps(child())} />
                                )}
                            </Each>
                        </Accordion>
                    </AccordionPanel>
                </AccordionItem>
            }
        >
            <View style={{ flexDirection: "row", paddingLeft: 20, paddingVertical: 2 }}>
                <Text
                    style={{
                        fontSize: 13,
                        color: color(props.contents),
                    }}
                >
                    {`${nodeIsDir(props.contents.value) ? "📁" : "📄"} ${nodeName(props.contents.value)}`}
                </Text>
            </View>
        </If>
    );
}
