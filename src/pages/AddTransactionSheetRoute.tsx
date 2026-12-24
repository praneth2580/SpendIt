import { useLocation, useNavigate } from 'react-router-dom';
import BottomSheet from '../components/BottomSheet';
import QuickAddExpense from './QuickAddExpense';

export default function AddTransactionSheetRoute() {
  const navigate = useNavigate();
  const { key } = useLocation();

  const close = () => {
    // If the user came from somewhere else, go back; otherwise go home.
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  };

  return (
    <BottomSheet open hideHeader title="Add transaction" onClose={close}>
      <QuickAddExpense key={key} onClose={close} />
    </BottomSheet>
  );
}
