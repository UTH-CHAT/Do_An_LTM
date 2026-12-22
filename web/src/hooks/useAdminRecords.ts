import { useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { AdminDateContext } from '@/layouts/AdminLayout';
import type { AdminRecords } from '@/data/adminTypes';
import { loadAdminRecords, performAdminOperation, type AdminOperation } from '@/services/admin';

export function useAdminSession() {
  return useOutletContext<AdminDateContext>();
}

export function useAdminRecords() {
  const { account, date } = useAdminSession();
  const [data, setData] = useState<AdminRecords>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef(0);
  const running = useRef(false);

  async function refresh() {
    const key = ++request.current;
    setLoading(true);
    setError('');
    try {
      const next = await loadAdminRecords(account);
      if (key === request.current) setData(next);
    } catch {
      if (key === request.current) setError('Không thể tải dữ liệu quản trị.');
    } finally {
      if (key === request.current) setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const key = ++request.current;
    loadAdminRecords(account).then(next => {
      if (active && key === request.current) {
        setData(next);
        setLoading(false);
      }
    }).catch(() => {
      if (active && key === request.current) {
        setError('Không thể tải dữ liệu quản trị.');
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [account]);

  async function execute(operation: AdminOperation) {
    if (running.current) return;
    running.current = true;
    setPending(true);
    try {
      const message = await performAdminOperation(account, operation);
      setNotice(message);
      await refresh();
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  return { account, date, data, loading, error, pending, notice, clearNotice: () => setNotice(''), refresh, execute };
}
