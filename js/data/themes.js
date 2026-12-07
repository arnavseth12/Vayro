// name, group, background, sidebar, text, accent, font (s=sans, r=serif, m=mono)
// Colors are OKLCH: oklch(lightness chroma hue). Lightness is perceptual, so a theme's surfaces
// and text keep the same contrast steps even when you change the hue.
const THEMES = `Paper,Clean,oklch(0.975 0.022 82),oklch(0.938 0.035 76),oklch(0.300 0.035 58),oklch(0.560 0.150 40),s
Snow,Clean,oklch(0.993 0.003 248),oklch(0.962 0.009 248),oklch(0.281 0.029 253),oklch(0.530 0.107 253),s
Cream Library,Clean,oklch(0.968 0.020 88),oklch(0.933 0.029 88),oklch(0.318 0.026 69),oklch(0.511 0.089 63),r
Newsprint,Clean,oklch(0.961 0.008 91),oklch(0.928 0.012 92),oklch(0.178 0.000 0),oklch(0.252 0.000 0),r
Sage,Soft,oklch(0.971 0.010 131),oklch(0.938 0.023 131),oklch(0.303 0.039 135),oklch(0.536 0.109 137),s
Sakura,Soft,oklch(0.978 0.011 3),oklch(0.949 0.024 1),oklch(0.310 0.050 2),oklch(0.545 0.161 5),s
Lavender,Soft,oklch(0.977 0.012 296),oklch(0.945 0.024 296),oklch(0.300 0.050 291),oklch(0.531 0.166 289),s
Sky,Soft,oklch(0.981 0.010 239),oklch(0.953 0.022 239),oklch(0.314 0.053 244),oklch(0.548 0.127 244),s
Sunset,Soft,oklch(0.978 0.013 56),oklch(0.948 0.030 53),oklch(0.310 0.051 42),oklch(0.578 0.157 38),s
Lamplight,Dark,oklch(0.235 0.022 60),oklch(0.275 0.028 58),oklch(0.930 0.025 82),oklch(0.780 0.130 70),s
Chalk,Dark,oklch(0.239 0.000 0),oklch(0.273 0.000 0),oklch(0.925 0.000 0),oklch(0.766 0.108 260),s
Midnight,Dark,oklch(0.190 0.037 275),oklch(0.232 0.047 275),oklch(0.925 0.022 280),oklch(0.710 0.166 292),s
Ocean,Dark,oklch(0.230 0.040 242),oklch(0.278 0.047 241),oklch(0.944 0.024 217),oklch(0.756 0.116 190),s
Forest,Dark,oklch(0.228 0.025 159),oklch(0.273 0.032 158),oklch(0.935 0.023 152),oklch(0.767 0.116 145),s
Plum,Dark,oklch(0.236 0.031 311),oklch(0.275 0.040 311),oklch(0.932 0.023 317),oklch(0.737 0.140 320),s
Moon Night,Dark,oklch(0.233 0.057 277),oklch(0.283 0.080 276),oklch(0.935 0.034 291),oklch(0.804 0.110 294),s
Notebook,Study,oklch(0.993 0.007 107),oklch(0.956 0.012 107),oklch(0.311 0.050 265),oklch(0.543 0.174 30),r
Blueprint,Study,oklch(0.347 0.089 251),oklch(0.309 0.080 252),oklch(0.970 0.015 251),oklch(0.846 0.082 245),m
Café,Study,oklch(0.950 0.016 74),oklch(0.900 0.027 75),oklch(0.304 0.036 55),oklch(0.514 0.082 56),r
Rainy Day,Study,oklch(0.318 0.021 254),oklch(0.357 0.024 256),oklch(0.916 0.013 252),oklch(0.750 0.056 242),s
Lo-fi Room,Study,oklch(0.227 0.048 295),oklch(0.268 0.060 295),oklch(0.914 0.039 309),oklch(0.786 0.149 350),s
Terminal,Study,oklch(0.139 0.019 144),oklch(0.182 0.025 144),oklch(0.891 0.216 145),oklch(0.935 0.116 147),m
High Contrast,Access,oklch(0 0 0),oklch(0 0 0),oklch(1 0 0),oklch(0.917 0.192 101),s
Low Blue Light,Access,oklch(0.917 0.043 85),oklch(0.876 0.053 84),oklch(0.314 0.047 76),oklch(0.483 0.110 56),r
Easy Read,Access,oklch(0.976 0.015 90),oklch(0.940 0.023 91),oklch(0.252 0.000 0),oklch(0.475 0.114 249),e`.split('\n').map(l=>{
  const [name,group,bg,side,text,accent,font]=l.split(',');
  // Dark themes get lighter surfaces as they rise, light themes get soft shadows (see css/tokens.css).
  return {name,group,bg,side,text,accent,font,dark:parseFloat(bg.slice(6))<.55};
});
const FONTS={s:"ui-rounded,'SF Pro Rounded','Nunito',system-ui,sans-serif",r:'Georgia,serif',m:'ui-monospace,Menlo,monospace',e:'OpenDyslexic,Verdana,sans-serif'};
const ACCENTS=['oklch(0.546 0.215 263)','oklch(0.600 0.104 185)','oklch(0.627 0.170 149)','oklch(0.648 0.175 132)','oklch(0.681 0.142 76)','oklch(0.646 0.194 41)','oklch(0.577 0.215 27)','oklch(0.592 0.218 1)','oklch(0.591 0.257 323)','oklch(0.541 0.247 293)','oklch(0.511 0.230 277)','oklch(0.554 0.041 257)'];
