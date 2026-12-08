import pathlib
src = pathlib.Path("../main.ts").read_text()
def rep(s, old, new, n=1):
    assert s.count(old) >= n, f"NOT FOUND: {old[:80]}"
    return s.replace(old, new, n)
V={}
# lock variants
V["lock10"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {",
    "if (s >= 285 && gain > 0.010 && (gain > 0.015 || close < ps.peakPx * 0.997 || me.r4 < 0) && !ps.lockDone) {")
V["lock11"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {",
    "if (s >= 285 && gain > 0.011 && (gain > 0.015 || close < ps.peakPx * 0.997 || me.r4 < 0) && !ps.lockDone) {")
V["lock13"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {",
    "if (s >= 285 && gain > 0.013 && (gain > 0.015 || close < ps.peakPx * 0.997 || me.r4 < 0) && !ps.lockDone) {")
V["lockFadeStrict"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {",
    "if (s >= 285 && gain > 0.012 && (gain > 0.015 || (close < ps.peakPx * 0.995 && me.r4 < 0.002)) && !ps.lockDone) {")
V["lock284"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {",
    "if (s >= 284 && gain > 0.012 && (gain > 0.015 || close < ps.peakPx * 0.997 || me.r4 < 0) && !ps.lockDone) {")
# parabolic exit delay variants
V["paraR442"] = rep(src, "if (gain > PAR.paraGain && (stretch > 0.023 || me.r4 > 0.038) && s < 272) {",
    "if (gain > PAR.paraGain && (stretch > 0.023 || me.r4 > 0.042) && s < 272) {")
V["paraStretch26"] = rep(src, "if (gain > PAR.paraGain && (stretch > 0.023 || me.r4 > 0.038) && s < 272) {",
    "if (gain > PAR.paraGain && (stretch > 0.026 || me.r4 > 0.038) && s < 272) {")
V["paraBoth"] = rep(src, "if (gain > PAR.paraGain && (stretch > 0.023 || me.r4 > 0.038) && s < 272) {",
    "if (gain > PAR.paraGain && (stretch > 0.026 || me.r4 > 0.042) && s < 272) {")
V["paraGain85"] = rep(src, "paraGain: 0.080,", "paraGain: 0.085,")
# combos with lockFade
lf = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {",
    "if (s >= 285 && gain > 0.012 && (gain > 0.015 || close < ps.peakPx * 0.997 || me.r4 < 0) && !ps.lockDone) {")
V["lf+paraR442"] = rep(lf, "if (gain > PAR.paraGain && (stretch > 0.023 || me.r4 > 0.038) && s < 272) {",
    "if (gain > PAR.paraGain && (stretch > 0.023 || me.r4 > 0.042) && s < 272) {")
V["lf+paraStretch26"] = rep(lf, "if (gain > PAR.paraGain && (stretch > 0.023 || me.r4 > 0.038) && s < 272) {",
    "if (gain > PAR.paraGain && (stretch > 0.026 || me.r4 > 0.038) && s < 272) {")
V["lf+paraBoth"] = rep(lf, "if (gain > PAR.paraGain && (stretch > 0.023 || me.r4 > 0.038) && s < 272) {",
    "if (gain > PAR.paraGain && (stretch > 0.026 || me.r4 > 0.042) && s < 272) {")
for k,v in V.items():
    pathlib.Path(f"var31-{k}.ts").write_text(v); print("wrote",k)
