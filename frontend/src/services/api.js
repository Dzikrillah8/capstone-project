import axios from 'axios';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
    headers: {
        'Content-Type': 'application/json',
    },
    });

    // Sisipkan token JWT otomatis sebelum request dikirim
    api.interceptors.request.use((config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
    });

    // Jika token kadaluarsa (401), bersihkan sesi & arahkan ke /login
    api.interceptors.response.use(
    (response) => response,
    (error) => {
        const requestUrl = error.config?.url || '';
        const isAuthOrPasswordCheck =
        requestUrl.includes('/auth/login') || requestUrl.includes('/password');
        if (
        error.response?.status === 401 && !isAuthOrPasswordCheck)
        {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('user');
        window.location.href = '/login';
        }
        return Promise.reject(error);
    }
);

export default api;