'use client';
import Dashboard from '@/components/Dashboard';
import { demoApi } from '@/lib/demo';

export default function DemoPage() {
  return <Dashboard call={demoApi} user={{ email: 'demo viewer' }} demo />;
}
