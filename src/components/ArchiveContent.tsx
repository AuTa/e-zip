/**
 * 原：ArchiveContent.tsx 用 Solid For + Accordion 递归渲染文件树，unziped 高亮来自 store。
 * 现：NSH Each + If/else；高亮由 FileTree.unziped 决定，路径/名称在 JSX 表达式中读取以保持响应式。
 */
import { Text, View } from "nsh";
import {
    Accordion,
    AccordionHeader,
    AccordionItem,
    AccordionPanel,
    AccordionTrigger,
} from "shadcn-nsh/accordion";

import { colors, type FileTree } from "../model";
import { nodeIsDir, nodeName, nodePath } from "../utils";

export function ArchiveContent(props: { contents: FileTree; prefix?: string }) {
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
                                    color: props.contents.unziped ? colors.violet : colors.ink,
                                }}
                            >
                                {`📁 ${nodeName(props.contents.value)}`}
                            </Text>
                        </AccordionTrigger>
                    </AccordionHeader>
                    <AccordionPanel>
                        <Accordion multiple>
                            <Each of={props.contents.children}>
                                {(child) => (
                                    <ArchiveContent
                                        contents={child()}
                                        prefix={nodePath(props.contents, props.prefix)}
                                    />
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
                        color: props.contents.unziped ? colors.violet : colors.ink,
                    }}
                >
                    {`${nodeIsDir(props.contents.value) ? "📁" : "📄"} ${nodeName(props.contents.value)}`}
                </Text>
            </View>
        </If>
    );
}
