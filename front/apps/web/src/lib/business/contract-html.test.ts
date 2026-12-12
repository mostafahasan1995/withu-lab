import { describe, expect, it } from "vitest";
import {
  cleanContractHtml,
  contractEditorHtml,
  contractStats,
  contractText,
  escapeText,
  isBlankContract,
} from "./contract-html";

describe("cleanContractHtml", () => {
  it("keeps the editor's formatting tags and attributes", () => {
    const html =
      '<h2 align="center">عقد إيجار</h2><p align="right">بين <strong>المؤجر</strong> و<em>المستأجر</em></p>' +
      "<ol><li>البند <u>الأول</u></li><li><s>قديم</s> <sub>1</sub><sup>2</sup></li></ol>" +
      '<blockquote>اقتباس</blockquote><pre>code</pre><p><mark>مهم</mark> <font color="#AA0000">أحمر</font><br></p>'; // style-lint-ignore
    expect(cleanContractHtml(html)).toBe(
      '<h2 align="center">عقد إيجار</h2><p align="right">بين <strong>المؤجر</strong> و<em>المستأجر</em></p>' +
        "<ol><li>البند <u>الأول</u></li><li><s>قديم</s> <sub>1</sub><sup>2</sup></li></ol>" +
        '<blockquote>اقتباس</blockquote><pre>code</pre><p><mark>مهم</mark> <font color="#aa0000">أحمر</font><br></p>', // style-lint-ignore
    );
  });

  it("writes b/i/strike/del as strong/em/s", () => {
    expect(cleanContractHtml("<b>a</b><i>b</i><strike>c</strike><del>d</del>")).toBe(
      "<strong>a</strong><em>b</em><s>c</s><s>d</s>",
    );
  });

  it("drops scripts, event handlers, styles, links and unknown tags", () => {
    const dirty =
      '<p onclick="alert(1)" style="color:red" class="x">a</p><script>alert(2)</script>' +
      '<img src=x onerror="alert(3)"><a href="javascript:alert(4)">link</a>' +
      "<style>p{}</style><iframe src='//evil'></iframe><svg><script>alert(5)</script></svg>" +
      '<span style="background:red">b</span><!-- note --><font color="red" face="x">c</font>';
    const clean = cleanContractHtml(dirty);
    expect(clean).toBe("<p>a</p>linkb<font>c</font>");
    expect(clean).not.toMatch(/alert|style=|on\w+=|javascript/);
  });

  it("escapes stray brackets and closes what is left open", () => {
    expect(cleanContractHtml("<p>1 < 2 & 3 > 2 &amp; done")).toBe(
      "<p>1 &lt; 2 &amp; 3 &gt; 2 &amp; done</p>",
    );
    expect(cleanContractHtml('<p>"x"</p></div></strong>')).toBe("<p>&quot;x&quot;</p>");
    expect(cleanContractHtml("<ul><li>a<li>b</ul>")).toBe("<ul><li>a<li>b</li></li></ul>");
    // Broken nesting never rebuilds a tag: the leftovers are escaped text.
    expect(cleanContractHtml("<scr<script>ipt>alert(1)</script>")).toBe("ipt&gt;alert(1)");
    expect(cleanContractHtml('<p title="a>b">x</p>')).toBe("<p>x</p>");
  });

  it("only takes known alignments and hex colours", () => {
    expect(cleanContractHtml('<p align="middle">a</p><h1 align="LEFT">b</h1>')).toBe(
      '<p>a</p><h1 align="left">b</h1>',
    );
    expect(cleanContractHtml('<strong align="center">a</strong><p dir="rtl">b</p>')).toBe(
      '<strong>a</strong><p dir="rtl">b</p>',
    );
    expect(cleanContractHtml('<font color="javascript:x">a</font>')).toBe("<font>a</font>");
  });

  it("is stable: cleaning clean HTML changes nothing", () => {
    const once = cleanContractHtml('<p align="center">a &amp; <b>b</b></p><ul><li>c</li></ul>');
    expect(cleanContractHtml(once)).toBe(once);
  });
});

describe("contract text helpers", () => {
  it("turns a plain text contract into paragraphs for the editor", () => {
    expect(contractEditorHtml("البند 1\nالبند 2\n\nالخاتمة 1 < 2 & 3")).toBe(
      "<p>البند 1<br>البند 2</p><p>الخاتمة 1 &lt; 2 &amp; 3</p>",
    );
    expect(contractEditorHtml("<p>x</p><script>y</script>")).toBe("<p>x</p>");
    expect(contractEditorHtml("  ")).toBe("");
  });

  it("counts words and characters like the design's footer", () => {
    expect(contractStats("")).toEqual({ words: 0, chars: 0 });
    expect(contractStats("<p>عقد جديد مخصص للاختبار</p>")).toEqual({ words: 4, chars: 22 });
    expect(contractStats("<p>a&nbsp;b</p><p>c</p><br>")).toEqual({ words: 3, chars: 5 });
    expect(contractText("<p>&lt;x&gt; &#1593;&#x642;&#x62F;</p>")).toBe("<x> عقد\n");
  });

  it("finds a blank contract", () => {
    expect(isBlankContract("")).toBe(true);
    expect(isBlankContract("<p><br></p><p>&nbsp;</p>")).toBe(true);
    expect(isBlankContract("<p>.</p>")).toBe(false);
  });

  it("escapes text but keeps character references", () => {
    expect(escapeText('a & b &amp; &#39; <c> "d"')).toBe(
      "a &amp; b &amp; &#39; &lt;c&gt; &quot;d&quot;",
    );
  });
});
