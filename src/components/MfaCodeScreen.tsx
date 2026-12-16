import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { useAuth } from '../data/AuthProvider';
import { describeMfaError } from '../domain/auth';
import { isOnline } from '../lib/online';
import { colors, space } from '../theme';
import { Button } from './Button';
import { Card } from './Card';
import { FadeIn } from './FadeIn';
import { Logo } from './Logo';
import { Screen } from './Screen';
import { Text } from './Text';
import { TextField } from './TextField';

/** segunda etapa do login: o código de 6 dígitos do app autenticador. */
export function MfaCodeScreen() {
  const auth = useAuth();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setProblem(null);
    setLoading(true);
    try {
      await auth.verifyMfa(code);
    } catch (err) {
      setProblem(describeMfaError(err, isOnline()));
      setLoading(false);
    }
  };

  return (
    <Screen>
      <FadeIn style={styles.hero}>
        <Logo height={72} slogan />
        <Text variant="title" center style={{ marginTop: space.xxl }}>
          só mais uma etapa
        </Text>
        <Text color={colors.textSoft} center style={styles.lead}>
          abra seu app autenticador e digite o código de 6 dígitos do teo.
        </Text>
      </FadeIn>
      <Card style={{ gap: space.lg }}>
        <TextField
          label="código"
          value={code}
          onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          inputMode="numeric"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          placeholder="000000"
          onSubmitEditing={submit}
          autoFocus
        />
        {problem ? (
          <Text variant="small" color={colors.danger} center>
            {problem}
          </Text>
        ) : null}
        <Button label="entrar" onPress={submit} loading={loading} disabled={code.length !== 6} />
        <Button label="sair" variant="ghost" onPress={() => auth.signOut()} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingTop: space.xxxl, paddingBottom: space.xxl },
  lead: { marginTop: space.md, maxWidth: 320 },
});
