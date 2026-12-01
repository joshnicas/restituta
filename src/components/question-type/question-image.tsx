import { useEffect, useState } from "react";
import {
  Image,
  Platform,
  StyleSheet,
  View,
  type ImageProps,
  type ImageStyle,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SvgXml } from "react-native-svg";

type QuestionImageProps = {
  source: ImageSourcePropType;
  style?: StyleProp<ViewStyle | ImageStyle>;
  resizeMode?: ImageProps["resizeMode"];
};

const ignoreSvgLoadError = () => undefined;

function getSvgDimension(rootTag: string, name: "width" | "height"): string | null {
  const value = rootTag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, "i"))?.[2]?.trim();
  const numericValue = value?.match(/^((?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(?:px)?$/i)?.[1];
  if (!numericValue || !Number.isFinite(Number(numericValue)) || Number(numericValue) <= 0) return null;
  return numericValue;
}

function addViewBoxWhenMissing(xml: string): string {
  const rootTag = xml.match(/<svg\b[^>]*>/i)?.[0];
  if (!rootTag || /\sviewBox\s*=/i.test(rootTag)) return xml;

  const width = getSvgDimension(rootTag, "width");
  const height = getSvgDimension(rootTag, "height");
  if (!width || !height) return xml;

  const normalizedRootTag = rootTag.replace(/<svg\b/i, `<svg viewBox="0 0 ${width} ${height}"`);
  return xml.replace(rootTag, () => normalizedRootTag);
}

function RemoteSvgImage({ uri, resizeMode }: { uri: string; resizeMode: ImageProps["resizeMode"] }) {
  const [xml, setXml] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setXml(null);

    void fetch(uri)
      .then((response) => {
        if (!response.ok) throw new Error(`SVG request failed (${response.status})`);
        return response.text();
      })
      .then((responseXml) => {
        if (active) setXml(addViewBoxWhenMissing(responseXml));
      })
      .catch(() => {
        if (active) setXml(null);
      });

    return () => {
      active = false;
    };
  }, [uri]);

  return (
    <SvgXml
      xml={xml}
      width="100%"
      height="100%"
      preserveAspectRatio={getPreserveAspectRatio(resizeMode)}
      style={StyleSheet.absoluteFill}
      onError={ignoreSvgLoadError}
    />
  );
}

function getRemoteSvgUri(source: ImageSourcePropType): string | null {
  if (!source || typeof source !== "object" || Array.isArray(source)) return null;

  const uri = (source as { uri?: unknown }).uri;
  if (typeof uri !== "string" || !uri) return null;

  const path = uri.split(/[?#]/, 1)[0];
  let decodedPath = path;
  try {
    decodedPath = decodeURIComponent(path);
  } catch {
    // Keep the original path if a URL contains malformed escape characters.
  }
  if (/\.svg$/i.test(decodedPath)) return uri;

  const format = uri.match(/[?&](?:format|fm|type|response-content-type)=([^&#]+)/i)?.[1];
  if (!format) return null;

  let decodedFormat = format;
  try {
    decodedFormat = decodeURIComponent(format);
  } catch {
    // Compare the original parameter if it is not valid percent-encoding.
  }

  return /^(?:svg|image\/svg\+xml)$/i.test(decodedFormat) ? uri : null;
}

function getPreserveAspectRatio(resizeMode: ImageProps["resizeMode"]): string {
  if (resizeMode === "cover") return "xMidYMid slice";
  if (resizeMode === "stretch") return "none";
  return "xMidYMid meet";
}

/** Renders remote SVG question media with react-native-svg on native platforms. */
export default function QuestionImage({
  source,
  style,
  resizeMode = "contain",
}: QuestionImageProps) {
  const uri = Platform.OS === "web" ? null : getRemoteSvgUri(source);

  if (!uri) {
    return <Image source={source} style={style as StyleProp<ImageStyle>} resizeMode={resizeMode} />;
  }

  return (
    <View style={style as StyleProp<ViewStyle>}>
      <RemoteSvgImage key={uri} uri={uri} resizeMode={resizeMode} />
    </View>
  );
}
