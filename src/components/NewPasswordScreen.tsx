import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { useAuth } from '../data/AuthProvider';
import { describeAuthError, MIN_PASSWORD, validateNewPassword } from '../domain/auth';
import { isOnline } from '../lib/online';
import { colors, space } from '../theme';
import { Button } from './Button';
import { Card } from './Card';
import { FadeIn } from './FadeIn';
import { Logo } from './Logo';
import { Screen } from './Screen';
import { Text } from './Text';
import { TextField } from './TextField';

/** aparece quando a pessoa abre o link de "esqueci minha senha": ela escolhe a nova senha antes de entrar no app. */
export function NewPasswordScreen() {
  const auth = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const weak = validateNewPassword(password);
    if (weak) return setProblem(weak);
    if (password !== confirm) return setProblem('as duas senhas não estão iguais.');
    setProblem(null);
    setLoading(true);
    try {
      await auth.updatePassword(password);
    } catch (err) {
      setProblem(describeAuthError(err, isOnline()).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <FadeIn style={styles.hero}>
        <Logo height={72} slogan />
        <Text variant="title" center style={{ marginTop: space.xxl }}>
          crie uma nova senha
        </Text>
      </FadeIn>
      <Card style={{ gap: space.lg }}>
        <TextField
          label="nova senha"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          placeholder={`pelo menos ${MIN_PASSWORD} caracteres, com letras e números`}
        />
        <TextField
          label="repita a nova senha"
          value={confirm}
          onChangeText={setConfirm}
          secureTextEntry
          autoComplete="new-password"
          onSubmitEditing={submit}
        />
        {problem ? (
          <Text variant="small" color={colors.danger} center>
            {problem}
          </Text>
        ) : null}
        <Button label="salvar nova senha" onPress={submit} loading={loading} />
        <Button label="cancelar e sair" variant="secondary" onPress={() => auth.signOut()} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingTop: space.xxxl, paddingBottom: space.xxl },
});
