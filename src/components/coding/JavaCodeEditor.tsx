import React, { useRef, useState } from "react";
import Editor, { Monaco } from "@monaco-editor/react";
import {
  Maximize2,
  Minimize2,
  Moon,
  Sun,
  Wand2,
  RotateCcw,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export const DEFAULT_JAVA_TEMPLATE = `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);

        // Write your solution here

        sc.close();
    }
}`;

let javaMonacoConfigured = false;

function formatJavaSource(code: string): string {
  const lines = code.replace(/\r\n/g, "\n").split("\n");
  let indent = 0;
  const formatted: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (formatted.length > 0 && formatted[formatted.length - 1] !== "") {
        formatted.push("");
      }
      continue;
    }

    const startsWithClosing = trimmed.startsWith("}") || trimmed.startsWith(")");
    const effectiveIndent = Math.max(0, startsWithClosing ? indent - 1 : indent);
    formatted.push(`${"    ".repeat(effectiveIndent)}${trimmed}`);

    // Update brace depth ignoring string literals and line comments
    const stripped = trimmed
      .replace(/"(?:\\.|[^"\\])*"/g, '""')
      .replace(/\/\/.*$/, "");
    const opens = (stripped.match(/\{/g) || []).length;
    const closes = (stripped.match(/\}/g) || []).length;
    indent = Math.max(0, indent + opens - closes);
  }

  return formatted.join("\n").trimEnd() + "\n";
}

function registerJavaLanguageEnhancements(monaco: Monaco) {
  if (javaMonacoConfigured) return;
  javaMonacoConfigured = true;

  monaco.languages.registerDocumentFormattingEditProvider("java", {
    provideDocumentFormattingEdits(model) {
      return [
        {
          range: model.getFullModelRange(),
          text: formatJavaSource(model.getValue()),
        },
      ];
    },
  });

  monaco.languages.registerCompletionItemProvider("java", {
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      const kind = monaco.languages.CompletionItemKind;
      const insertRule = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;

      const suggestions = [
        {
          label: "sout",
          kind: kind.Snippet,
          insertText: "System.out.println(${1});",
          insertTextRules: insertRule,
          documentation: "Print line to standard output",
          range,
        },
        {
          label: "psvm",
          kind: kind.Snippet,
          insertText: "public static void main(String[] args) {\n    ${1}\n}",
          insertTextRules: insertRule,
          documentation: "Java main entry point",
          range,
        },
        {
          label: "fori",
          kind: kind.Snippet,
          insertText: "for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n    ${3}\n}",
          insertTextRules: insertRule,
          documentation: "Indexed for loop",
          range,
        },
        {
          label: "Scanner",
          kind: kind.Class,
          insertText: "Scanner sc = new Scanner(System.in);",
          documentation: "java.util.Scanner standard input reader",
          range,
        },
        {
          label: "ArrayList",
          kind: kind.Class,
          insertText: "List<${1:Integer}> ${2:list} = new ArrayList<>();",
          insertTextRules: insertRule,
          documentation: "java.util.ArrayList",
          range,
        },
        {
          label: "HashMap",
          kind: kind.Class,
          insertText: "Map<${1:Integer}, ${2:Integer}> ${3:map} = new HashMap<>();",
          insertTextRules: insertRule,
          documentation: "java.util.HashMap",
          range,
        },
        {
          label: "HashSet",
          kind: kind.Class,
          insertText: "Set<${1:Integer}> ${2:set} = new HashSet<>();",
          insertTextRules: insertRule,
          documentation: "java.util.HashSet",
          range,
        },
        {
          label: "StringBuilder",
          kind: kind.Class,
          insertText: "StringBuilder ${1:sb} = new StringBuilder();",
          insertTextRules: insertRule,
          documentation: "Mutable string buffer",
          range,
        },
        {
          label: "Arrays.sort",
          kind: kind.Method,
          insertText: "Arrays.sort(${1:arr});",
          insertTextRules: insertRule,
          documentation: "Sort array in ascending order",
          range,
        },
        {
          label: "Collections.sort",
          kind: kind.Method,
          insertText: "Collections.sort(${1:list});",
          insertTextRules: insertRule,
          documentation: "Sort list in ascending order",
          range,
        },
      ];

      return { suggestions };
    },
  });
}

export interface JavaCodeEditorProps {
  value: string;
  onChange: (code: string) => void;
  defaultTemplate?: string;
  saveStatus?: "saved" | "saving" | "unsaved";
  disableClipboard?: boolean;
  disableCopy?: boolean;
  disablePaste?: boolean;
  disableCut?: boolean;
  blockSelectAll?: boolean;
  onRestrictedClipboard?: (type: "COPY_ATTEMPT" | "PASTE_ATTEMPT" | "CUT_ATTEMPT") => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  readOnly?: boolean;
}

export const JavaCodeEditor: React.FC<JavaCodeEditorProps> = ({
  value,
  onChange,
  defaultTemplate = DEFAULT_JAVA_TEMPLATE,
  saveStatus = "saved",
  disableClipboard = true,
  disableCopy,
  disablePaste,
  disableCut,
  blockSelectAll = false,
  onRestrictedClipboard,
  isFullscreen = false,
  onToggleFullscreen,
  readOnly = false,
}) => {
  const effectiveDisableCopy = disableCopy ?? disableClipboard;
  const effectiveDisablePaste = disablePaste ?? disableClipboard;
  const effectiveDisableCut = disableCut ?? disableClipboard;
  const anyClipboardBlocked = effectiveDisableCopy || effectiveDisablePaste || effectiveDisableCut;
  const [theme, setTheme] = useState<"vs-dark" | "light">("vs-dark");
  const [fontSize, setFontSize] = useState<number>(14);
  const editorRef = useRef<any>(null);

  const handleFormat = () => {
    if (editorRef.current) {
      const action = editorRef.current.getAction("editor.action.formatDocument");
      if (action) {
        action.run();
        return;
      }
    }
    onChange(formatJavaSource(value));
  };

  const handleReset = () => {
    onChange(defaultTemplate);
  };

  const isDark = theme === "vs-dark";

  return (
    <div
      className={`flex flex-col h-full min-h-0 ${isDark ? "bg-[#1e1e1e] text-slate-200" : "bg-white text-slate-800"}`}
      onCopy={(e) => {
        if (effectiveDisableCopy) {
          e.preventDefault();
          onRestrictedClipboard?.("COPY_ATTEMPT");
        }
      }}
      onPaste={(e) => {
        if (effectiveDisablePaste) {
          e.preventDefault();
          onRestrictedClipboard?.("PASTE_ATTEMPT");
        }
      }}
      onCut={(e) => {
        if (effectiveDisableCut) {
          e.preventDefault();
          onRestrictedClipboard?.("CUT_ATTEMPT");
        }
      }}
    >
      {/* Editor Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b ${
          isDark ? "bg-[#252526] border-slate-700" : "bg-slate-100 border-slate-200"
        }`}
      >
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-bold px-2.5 py-1 rounded border ${
              isDark
                ? "bg-[#333333] border-slate-600 text-emerald-400"
                : "bg-white border-slate-300 text-emerald-700"
            }`}
          >
            Java
          </span>

          <select
            aria-label="Font size"
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className={`text-xs font-mono rounded px-2 py-1 border cursor-pointer focus:outline-none ${
              isDark
                ? "bg-[#333333] border-slate-600 text-slate-200"
                : "bg-white border-slate-300 text-slate-700"
            }`}
          >
            {[12, 13, 14, 15, 16, 18, 20].map((sz) => (
              <option key={sz} value={sz}>
                {sz}px
              </option>
            ))}
          </select>

          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded">
            {saveStatus === "saving" ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-amber-400" />
                <span className="text-amber-400">Saving...</span>
              </>
            ) : saveStatus === "unsaved" ? (
              <>
                <AlertCircle className="h-3 w-3 text-amber-400" />
                <span className="text-amber-400">Unsaved</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                <span className={isDark ? "text-emerald-400" : "text-emerald-700"}>Autosaved</span>
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleFormat}
            disabled={readOnly}
            title="Format Java code"
            className={`h-7 px-2 text-xs gap-1 ${
              isDark ? "text-slate-300 hover:bg-slate-700 hover:text-white" : "text-slate-700 hover:bg-slate-200"
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" /> Format
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            disabled={readOnly}
            title="Reset to default Java template"
            className={`h-7 px-2 text-xs gap-1 ${
              isDark ? "text-slate-300 hover:bg-slate-700 hover:text-white" : "text-slate-700 hover:bg-slate-200"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setTheme(isDark ? "light" : "vs-dark")}
            title={isDark ? "Switch to Light Theme" : "Switch to Dark Theme"}
            className={`h-7 px-2 text-xs gap-1 ${
              isDark ? "text-slate-300 hover:bg-slate-700 hover:text-white" : "text-slate-700 hover:bg-slate-200"
            }`}
          >
            {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
            {isDark ? "Light" : "Dark"}
          </Button>

          {onToggleFullscreen && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleFullscreen}
              title={isFullscreen ? "Exit Editor Fullscreen" : "Fullscreen Editor"}
              className={`h-7 px-2 text-xs gap-1 ${
                isDark ? "text-slate-300 hover:bg-slate-700 hover:text-white" : "text-slate-700 hover:bg-slate-200"
              }`}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              {isFullscreen ? "Exit" : "Fullscreen"}
            </Button>
          )}
        </div>
      </div>

      {/* Monaco Editor */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          language="java"
          theme={theme}
          value={value}
          onChange={(val) => onChange(val ?? "")}
          beforeMount={(monaco) => {
            registerJavaLanguageEnhancements(monaco);
          }}
          onMount={(editor, monaco) => {
            editorRef.current = editor;
            if (effectiveDisableCopy) {
              editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyC, () => {
                onRestrictedClipboard?.("COPY_ATTEMPT");
              });
            }
            if (effectiveDisablePaste) {
              editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV, () => {
                onRestrictedClipboard?.("PASTE_ATTEMPT");
              });
            }
            if (effectiveDisableCut) {
              editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyX, () => {
                onRestrictedClipboard?.("CUT_ATTEMPT");
              });
            }
            if (blockSelectAll) {
              editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyA, () => {});
            }
            if (anyClipboardBlocked) {
              editor.onContextMenu((e: any) => {
                e.event?.preventDefault?.();
                e.event?.stopPropagation?.();
              });
            }
          }}
          options={{
            readOnly,
            fontSize,
            fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
            minimap: { enabled: false },
            lineNumbers: "on",
            autoIndent: "full",
            matchBrackets: "always",
            bracketPairColorization: { enabled: true },
            folding: true,
            showFoldingControls: "always",
            formatOnType: true,
            formatOnPaste: !effectiveDisablePaste,
            suggestOnTriggerCharacters: true,
            quickSuggestions: true,
            wordBasedSuggestions: "allDocuments",
            tabSize: 4,
            insertSpaces: true,
            wordWrap: "on",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            renderLineHighlight: "all",
            padding: { top: 12 },
            contextmenu: !anyClipboardBlocked,
            copyWithSyntaxHighlighting: false,
          }}
        />
      </div>
    </div>
  );
};

export default JavaCodeEditor;
