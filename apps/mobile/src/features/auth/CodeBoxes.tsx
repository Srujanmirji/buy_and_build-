import { StyleSheet, Text, TextInput, View } from 'react-native';
import { CODE_LENGTH } from '@/features/auth/signIn';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Past this they no longer fit their boxes on a 360 wide phone. */
const DIGIT_MAX_SCALE = 1.6;

export interface CodeBoxesProps {
  code: string;
  /** The code the server refused: still shown, in red, until another digit is typed. */
  refused: string;
  onChange: (text: string) => void;
  /** Backspace under a refused code: the field is already empty, so no change would say it. */
  onClearRefused: () => void;
}

/**
 * Six boxes drawn under one invisible field, so the phone's keyboard, a paste
 * and the code read from the SMS all arrive as they would in any text field.
 */
export function CodeBoxes({ code, refused, onChange, onClearRefused }: CodeBoxesProps) {
  const c = useColors();
  const isRefused = code === '' && refused !== '';
  const digits = isRefused ? refused : code;

  const look = (index: number) => {
    if (isRefused) return { backgroundColor: c.dangerPale, borderColor: c.danger, borderWidth: 2 };
    if (index === code.length)
      return { backgroundColor: c.page, borderColor: c.ink, borderWidth: 2 };
    return { backgroundColor: c.page, borderColor: c.controlLine };
  };

  return (
    <View>
      <View
        style={styles.boxes}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <View key={index} style={[styles.box, look(index)]}>
            {!isRefused && index === code.length ? (
              <View style={[styles.caret, { backgroundColor: c.ink }]} />
            ) : (
              <Text
                style={[textStyles.heading, { color: c.ink }]}
                maxFontSizeMultiplier={DIGIT_MAX_SCALE}
              >
                {digits[index]}
              </Text>
            )}
          </View>
        ))}
      </View>
      <TextInput
        style={[StyleSheet.absoluteFill, styles.input]}
        value={code}
        onChangeText={onChange}
        onKeyPress={({ nativeEvent }) => {
          if (isRefused && nativeEvent.key === 'Backspace') onClearRefused();
        }}
        caretHidden
        keyboardType="number-pad"
        /* iPhone offers the code from Messages; Android reads it from the SMS. */
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        /* Room for a second code: see `codeFrom`. */
        maxLength={2 * CODE_LENGTH}
        accessibilityLabel="6-digit code"
        autoFocus
      />
    </View>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: 8 },
  box: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  caret: { width: 2, height: 22 },
  // One dp wide letters: a tap anywhere puts the hidden cursor after the last digit, never between two.
  // Android draws letters set to 'transparent' in the default grey, so theirs is only almost clear.
  input: { padding: 0, fontSize: 1, color: 'rgba(255, 255, 255, 0.01)', backgroundColor: 'transparent' },
});
