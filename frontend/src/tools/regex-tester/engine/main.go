//go:build js && wasm

package main

import (
	"encoding/json"
	"regexp"
	"strings"
	"syscall/js"
)

const (
	maxMatches              = 100
	maxReplacementBytes     = 256 * 1024
	maxTemporaryOutputBytes = 16 * 1024 * 1024
)

type response struct {
	Error            string   `json:"error,omitempty"`
	Names            []string `json:"names,omitempty"`
	Matches          [][]int  `json:"matches"`
	Truncated        bool     `json:"truncated"`
	Replacement      *string  `json:"replacement,omitempty"`
	ReplacementError string   `json:"replacementError,omitempty"`
}

func evaluate(pattern string, text string, template *string) response {
	switch {
	case len(pattern) > 4096:
		return response{Error: "正则表达式最多支持 4 KiB。"}
	case len(text) > 65536:
		return response{Error: "测试文本最多支持 64 KiB，请截取需要匹配的片段。"}
	case template != nil && len(*template) > 1024:
		return response{Error: "替换模板最多支持 1 KiB。"}
	}

	expression, err := regexp.Compile(pattern)
	if err != nil {
		return response{Error: "表达式不符合 Go regexp 语法。\n" + err.Error()}
	}
	matches := expression.FindAllStringSubmatchIndex(text, maxMatches+1)
	result := response{Names: expression.SubexpNames(), Matches: matches}
	if len(matches) > maxMatches {
		result.Truncated = true
		result.Matches = matches[:maxMatches]
	}
	if template == nil {
		return result
	}
	// Each reference can only expand to a substring of its non-overlapping match.
	maxOutput := len(text) + (len(text)+1)*len(*template) + len(text)*strings.Count(*template, "$")
	if maxOutput > maxTemporaryOutputBytes {
		result.ReplacementError = "测试文本和替换模板的组合可能生成过大结果，请缩小测试范围。"
		return result
	}
	replaced := expression.ReplaceAllString(text, *template)
	if len(replaced) > maxReplacementBytes {
		result.ReplacementError = "替换结果超过 256 KiB，请缩小测试范围。"
		return result
	}
	result.Replacement = &replaced
	return result
}

func main() {
	test := js.FuncOf(func(_ js.Value, args []js.Value) any {
		var template *string
		if value := args[2]; value.Type() == js.TypeString {
			text := value.String()
			template = &text
		}
		result, _ := json.Marshal(evaluate(args[0].String(), args[1].String(), template))
		return string(result)
	})
	js.Global().Call("leeToolboxRegexpReady", test)
	select {}
}
