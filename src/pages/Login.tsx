import React, { useEffect, useState } from 'react';
import { authErrorMessage, authRetryAfter } from '../services/api';
import { Link, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAuth } from '../contexts/AuthContext';
import { getPostLoginPath } from '@/lib/roles';
import { PiggyBank } from 'lucide-react';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);
  const navigate = useNavigate();
  const { login } = useAuth();

  useEffect(() => {
    if (!retryAfter) return;
    const timer = window.setTimeout(() => {
      setRetryAfter(0);
      setError('');
    }, retryAfter * 1000);
    return () => window.clearTimeout(timer);
  }, [retryAfter]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || retryAfter) return;
    setError('');
    setLoading(true);
    
    try {
      const user = await login(username, password);
      navigate(getPostLoginPath(user.role));
    } catch (err) {
      setError(authErrorMessage(err, 'Failed to login'));
      setRetryAfter(authRetryAfter(err) ?? 0);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-slate-100 dark:bg-slate-950 p-4">
      <Card className="w-full max-w-md shadow-lg border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <PiggyBank className="h-12 w-12 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">Sign in to SwineSys</CardTitle>
          <CardDescription>Enter your username and password below</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            {error && <div role="alert" className="p-3 text-sm text-red-500 bg-red-50 rounded-md">{error}</div>}
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input id="username" type="text" placeholder="admin" value={username} onChange={e => setUsername(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="flex items-center space-x-2">
                <Input id="password" type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} required />
                <Button type="button" variant="outline" size="icon" onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? "🙈" : "👁️"}
                </Button>
              </div>
            </div>
            <Button type="submit" className="w-full min-h-11" disabled={loading || retryAfter > 0}>
              {loading ? 'Signing in...' : retryAfter ? 'Please wait' : 'Sign In'}
            </Button>
          </form>
          <Link className="mt-4 block text-center text-sm text-primary underline" to="/privacy">Data privacy notice</Link>
        </CardContent>
      </Card>
    </div>
  );
}
