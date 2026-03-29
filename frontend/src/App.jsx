import { useEffect, useState } from "react";
import MicIcon from "@mui/icons-material/Mic";
import StopCircleIcon from "@mui/icons-material/StopCircle";
import LogoutIcon from "@mui/icons-material/Logout";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import LoginIcon from "@mui/icons-material/Login";
import SearchIcon from "@mui/icons-material/Search";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import EditIcon from "@mui/icons-material/Edit";
import PlaylistAddIcon from "@mui/icons-material/PlaylistAdd";
import DeleteIcon from "@mui/icons-material/Delete";
import GroupIcon from "@mui/icons-material/Group";
import ManageSearchIcon from "@mui/icons-material/ManageSearch";
import {
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Pagination,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Toolbar,
  Typography,
} from "@mui/material";

import {
  createAdminCommand,
  createManagedUser,
  createTranscription,
  deleteTranscription,
  deleteAdminCommand,
  deleteManagedUser,
  fetchAdminUsers,
  fetchAdminCommands,
  fetchAudioBlob,
  fetchCommands,
  fetchFilteredTranscriptions,
  fetchTranscriptions,
  getProfile,
  loginUser,
  updateTranscription,
} from "./api";

const initialAuthForm = { username: "", password: "" };
const initialFilters = { command: "", parameters: "", operator: "", dateFrom: "", dateTo: "" };
const initialUserForm = { username: "", password: "", role: "operator" };
const initialCommandForm = { name: "", aliases: "" };
const roleLabels = { admin: "Администратор", operator: "Оператор" };
const PAGE_SIZE = 5;

function App() {
  const [authForm, setAuthForm] = useState(initialAuthForm);
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  });
  const [items, setItems] = useState([]);
  const [commands, setCommands] = useState([]);
  const [filters, setFilters] = useState(initialFilters);
  const [userForm, setUserForm] = useState(initialUserForm);
  const [commandForm, setCommandForm] = useState(initialCommandForm);
  const [users, setUsers] = useState([]);
  const [usersDialogOpen, setUsersDialogOpen] = useState(false);
  const [commandsDialogOpen, setCommandsDialogOpen] = useState(false);
  const [usersPage, setUsersPage] = useState(1);
  const [commandsPage, setCommandsPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [editText, setEditText] = useState("");
  const [editCommandId, setEditCommandId] = useState("");
  const [editCommand, setEditCommand] = useState("");
  const [editParameters, setEditParameters] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [audioLoading, setAudioLoading] = useState(false);
  const [recorder, setRecorder] = useState(null);
  const [toast, setToast] = useState({ open: false, message: "", severity: "success" });

  const showToast = (message, severity = "success") => {
    setToast({ open: true, message, severity });
  };

  useEffect(() => {
    if (!token) {
      return;
    }

    let cancelled = false;

    async function bootstrap() {
      try {
        const profileResult = await getProfile(token);
        const requests = [fetchTranscriptions(token), fetchCommands(token)];
        if (profileResult.user.role === "admin") {
          requests.push(fetchAdminUsers(token));
          requests.push(fetchAdminCommands(token));
        }

        const [itemsResult, commandsResult, adminUsersResult, adminCommandsResult] = await Promise.all(requests);
        if (cancelled) {
          return;
        }

        const mergedCommands = adminCommandsResult?.items || commandsResult.items;
        setUser(profileResult.user);
        setItems(itemsResult.items);
        setCommands(mergedCommands || []);
        setUsers(adminUsersResult?.items || []);
      } catch (error) {
        if (!cancelled) {
          logout();
          showToast(error.message, "error");
        }
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!selectedItem || !token) {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
      setAudioUrl("");
      return;
    }

    let cancelled = false;
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl("");
    }

    async function loadAudio() {
      try {
        setAudioLoading(true);
        const blob = await fetchAudioBlob(token, selectedItem.audioPath);
        if (cancelled) {
          return;
        }
        setAudioUrl(URL.createObjectURL(blob));
      } catch (error) {
        if (!cancelled) {
          showToast(error.message, "error");
        }
      } finally {
        if (!cancelled) {
          setAudioLoading(false);
        }
      }
    }

    loadAudio();
    return () => {
      cancelled = true;
    };
  }, [selectedItem, token]);

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken("");
    setUser(null);
    setItems([]);
    setCommands([]);
    setSelectedItem(null);
  };

  const persistSession = (accessToken, userData) => {
    localStorage.setItem("token", accessToken);
    localStorage.setItem("user", JSON.stringify(userData));
    setToken(accessToken);
    setUser(userData);
  };

  const handleFieldChange = (setter, field) => (event) => {
    setter((current) => ({ ...current, [field]: event.target.value }));
  };

  const submitAuth = async () => {
    setLoading(true);

    try {
      const result = await loginUser(authForm);
      persistSession(result.accessToken, result.user);
      const [loadedItems, loadedCommands] = await Promise.all([
        fetchTranscriptions(result.accessToken),
        fetchCommands(result.accessToken),
      ]);
      setItems(loadedItems.items);
      setCommands(loadedCommands.items);
      showToast("Вход выполнен.");
      setAuthForm(initialAuthForm);
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleCreatedItem = (item) => {
    setItems((current) => [item, ...current]);
    openItem(item);
    showToast("Результат распознавания получен. Проверьте команду и параметры.");
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      const nextChunks = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          nextChunks.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(nextChunks, { type: mediaRecorder.mimeType || "audio/webm" });
        mediaRecorder.stream.getTracks().forEach((track) => track.stop());
        await uploadAudio(blob, "command.webm");
      };

      setRecorder(mediaRecorder);
      mediaRecorder.start();
      setRecording(true);
      showToast("Идет запись голосовой команды...");
    } catch (error) {
      showToast(`Не удалось получить доступ к микрофону: ${error.message}`, "error");
    }
  };

  const stopRecording = () => {
    if (!recorder) {
      return;
    }
    recorder.stop();
    setRecording(false);
    showToast("Аудио отправляется на распознавание...");
  };

  const uploadAudio = async (fileOrBlob, name) => {
    if (!token) {
      return;
    }

    const formData = new FormData();
    formData.append("audio", fileOrBlob, name);
    formData.append("confirmed", "false");

    try {
      setLoading(true);
      const result = await createTranscription(token, formData);
      handleCreatedItem(result.item);
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] || null;
    setSelectedFile(file);
    if (file) {
      showToast(`Выбран файл: ${file.name}`);
    }
  };

  const uploadSelectedFile = async () => {
    if (!selectedFile) {
      return;
    }
    await uploadAudio(selectedFile, selectedFile.name);
    setSelectedFile(null);
  };

  const openItem = (item) => {
    setSelectedItem(item);
    setEditText(item.editedText || item.recognizedText || "");
    setEditCommandId(item.commandId || "");
    setEditCommand(item.command || "");
    setEditParameters(item.parameters || "");
  };

  const closeItem = () => {
    setSelectedItem(null);
    setEditText("");
    setEditCommandId("");
    setEditCommand("");
    setEditParameters("");
  };

  const saveItem = async (confirmResult) => {
    if (!selectedItem) {
      return;
    }

    try {
      setLoading(true);
      const result = await updateTranscription(token, selectedItem.id, {
        editedText: editText,
        commandId: editCommandId || null,
        command: editCommand,
        parameters: editParameters,
        confirmed: confirmResult,
      });
      setSelectedItem(result.item);
      setItems((current) => current.map((item) => (item.id === result.item.id ? result.item : item)));
      setEditCommandId(result.item.commandId || "");
      setEditCommand(result.item.command || "");
      setEditParameters(result.item.parameters || "");
      showToast(confirmResult ? "Результат подтвержден и сохранен в истории." : "Изменения карточки сохранены.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = async () => {
    try {
      setLoading(true);
      const result = await fetchFilteredTranscriptions(token, filters);
      setItems(result.items);
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const resetFilters = async () => {
    setFilters(initialFilters);
    try {
      setLoading(true);
      const result = await fetchTranscriptions(token);
      setItems(result.items);
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const createUser = async () => {
    try {
      setLoading(true);
      await createManagedUser(token, userForm);
      const refreshed = await fetchAdminUsers(token);
      setUsers(refreshed.items);
      setUserForm(initialUserForm);
      showToast("Пользователь создан администратором.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const createCommand = async () => {
    try {
      setLoading(true);
      const aliases = commandForm.aliases
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      const result = await createAdminCommand(token, {
        name: commandForm.name,
        aliases,
      });
      const refreshed = await fetchAdminCommands(token);
      setCommands(refreshed.items);
      setCommandsPage(1);
      setCommandForm(initialCommandForm);
      showToast(`Команда ${result.item.name} добавлена.`);
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const removeUser = async (id) => {
    try {
      setLoading(true);
      await deleteManagedUser(token, id);
      const refreshed = await fetchAdminUsers(token);
      setUsers(refreshed.items);
      showToast("Пользователь удален.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const removeCommand = async (id) => {
    try {
      setLoading(true);
      await deleteAdminCommand(token, id);
      const refreshed = await fetchAdminCommands(token);
      setCommands(refreshed.items);
      showToast("Команда удалена.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const pagedUsers = users.slice((usersPage - 1) * PAGE_SIZE, usersPage * PAGE_SIZE);
  const pagedCommands = commands.slice((commandsPage - 1) * PAGE_SIZE, commandsPage * PAGE_SIZE);

  const removeItem = async (id, closeAfterDelete = false) => {
    try {
      setLoading(true);
      await deleteTranscription(token, id);
      setItems((current) => current.filter((item) => item.id !== id));
      if (closeAfterDelete) {
        closeItem();
      }
      showToast("Запись удалена.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  if (!token || !user) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", background: "linear-gradient(135deg, #f4efe6 0%, #d8efe8 50%, #fde7d8 100%)", py: 4 }}>
        <Container maxWidth="sm">
          <Card elevation={8}>
            <CardContent sx={{ p: 4 }}>
              <Stack spacing={3}>
                <Box>
                  <Typography variant="h3" gutterBottom>
                    Voice Command Hub
                  </Typography>
                  <Typography color="text.secondary">
                    Вход в систему распознавания, проверки и хранения голосовых команд.
                  </Typography>
                </Box>

                <TextField label="Логин" value={authForm.username} onChange={handleFieldChange(setAuthForm, "username")} fullWidth />
                <TextField label="Пароль" type="password" value={authForm.password} onChange={handleFieldChange(setAuthForm, "password")} fullWidth />

                <Button variant="contained" size="large" startIcon={<LoginIcon />} onClick={submitAuth} disabled={loading}>
                  {loading ? <CircularProgress size={24} color="inherit" /> : "Войти"}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Container>
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: "100vh", background: "linear-gradient(180deg, #f4efe6 0%, #eef8f4 100%)" }}>
      <AppBar position="static" color="transparent" elevation={0}>
        <Toolbar sx={{ justifyContent: "space-between" }}>
          <Box>
            <Typography variant="h5">Панель оператора</Typography>
            <Typography color="text.secondary">
              Пользователь: {user.username} ({roleLabels[user.role] || user.role})
            </Typography>
          </Box>
          <Button color="secondary" variant="contained" startIcon={<LogoutIcon />} onClick={logout}>
            Выйти
          </Button>
        </Toolbar>
      </AppBar>

      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "0.95fr 1.35fr" }, gap: 3 }}>
          <Stack spacing={3}>
            <Card>
              <CardContent>
                <Stack spacing={3}>
                  <Typography variant="h5">Экран записи</Typography>
                  <Typography color="text.secondary">
                    Озвучьте команду с параметрами или загрузите тестовый аудиофайл. После распознавания откройте карточку записи и подтвердите результат.
                  </Typography>

                  <Stack direction="row" spacing={2}>
                    <Button variant="contained" color="primary" startIcon={<MicIcon />} onClick={startRecording} disabled={recording || loading} fullWidth>
                      Начать запись
                    </Button>
                    <Button variant="contained" color="secondary" startIcon={<StopCircleIcon />} onClick={stopRecording} disabled={!recording} fullWidth>
                      Остановить
                    </Button>
                  </Stack>

                  <Divider />

                  <Stack spacing={1.5}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      Тестирование через аудиофайл
                    </Typography>
                    <Button variant="outlined" component="label">
                      Выбрать аудиофайл
                      <input hidden type="file" accept=".wav,.mp3,.ogg,.m4a,.webm,.flac" onChange={handleFileChange} />
                    </Button>
                    <Typography color="text.secondary">
                      {selectedFile ? `Файл: ${selectedFile.name}` : "Поддерживаются wav, mp3, ogg, m4a, webm, flac."}
                    </Typography>
                    <Button variant="contained" onClick={uploadSelectedFile} disabled={!selectedFile || loading}>
                      Загрузить и распознать
                    </Button>
                  </Stack>

                  {loading && (
                    <Stack direction="row" spacing={2} alignItems="center">
                      <CircularProgress size={24} />
                      <Typography>Обработка аудио, очистка шума и распознавание...</Typography>
                    </Stack>
                  )}
                </Stack>
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <Stack spacing={2}>
                  <Typography variant="h5">Поиск и верификация</Typography>
                  <TextField label="Команда" value={filters.command} onChange={handleFieldChange(setFilters, "command")} fullWidth />
                  <TextField label="Параметры" value={filters.parameters} onChange={handleFieldChange(setFilters, "parameters")} fullWidth />
                  {user.role === "admin" && <TextField label="Оператор" value={filters.operator} onChange={handleFieldChange(setFilters, "operator")} fullWidth />}
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                    <TextField label="Дата с" type="date" value={filters.dateFrom} onChange={handleFieldChange(setFilters, "dateFrom")} InputLabelProps={{ shrink: true }} fullWidth />
                    <TextField label="Дата по" type="date" value={filters.dateTo} onChange={handleFieldChange(setFilters, "dateTo")} InputLabelProps={{ shrink: true }} fullWidth />
                  </Stack>
                  <Stack direction="row" spacing={2}>
                    <Button variant="contained" startIcon={<SearchIcon />} onClick={applyFilters} fullWidth>
                      Найти
                    </Button>
                    <Button variant="outlined" onClick={resetFilters} fullWidth>
                      Сбросить
                    </Button>
                  </Stack>
                </Stack>
              </CardContent>
            </Card>

            {user.role === "admin" && (
              <Card>
                <CardContent>
                  <Stack spacing={3}>
                    <Typography variant="h5">Администрирование</Typography>
                    <Typography color="text.secondary">
                      Управление пользователями и справочником команд вынесено в отдельные окна с таблицами и пагинацией.
                    </Typography>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                      <Button variant="contained" startIcon={<GroupIcon />} onClick={() => setUsersDialogOpen(true)} fullWidth>
                        Пользователи
                      </Button>
                      <Button variant="contained" startIcon={<ManageSearchIcon />} onClick={() => setCommandsDialogOpen(true)} fullWidth>
                        Команды
                      </Button>
                    </Stack>
                  </Stack>
                </CardContent>
              </Card>
            )}
          </Stack>

          <Card sx={{ minHeight: 640 }}>
            <CardContent>
              <Stack spacing={2}>
                <Typography variant="h5">История записей</Typography>
                <Divider />
                {items.length === 0 ? (
                  <Alert severity="info">Подходящие записи не найдены.</Alert>
                ) : (
                  <List sx={{ maxHeight: 920, overflow: "auto" }}>
                    {items.map((item) => (
                      <ListItem
                        key={item.id}
                        sx={{ mb: 2, borderRadius: 3, backgroundColor: "background.default", alignItems: "flex-start" }}
                        secondaryAction={
                          <Stack direction="row" spacing={1}>
                            <Button variant="outlined" startIcon={<EditIcon />} onClick={() => openItem(item)}>
                              Открыть карточку
                            </Button>
                            <Button color="error" variant="outlined" startIcon={<DeleteIcon />} onClick={() => removeItem(item.id)}>
                              Удалить
                            </Button>
                          </Stack>
                        }
                      >
                        <ListItemText
                          primary={
                            <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
                              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                                {item.displayText || "Текст не распознан"}
                              </Typography>
                              <Chip label={item.command || "Команда не выделена"} color="primary" size="small" />
                              <Chip label={item.parameters || "Параметры не выделены"} color="secondary" size="small" />
                              <Chip label={item.confirmed ? "Подтверждено" : "Ожидает проверки"} variant="outlined" size="small" />
                            </Stack>
                          }
                          secondary={
                            <Stack spacing={0.5} sx={{ mt: 1 }}>
                              <Typography component="span">Создано: {new Date(item.createdAt).toLocaleString("ru-RU")}</Typography>
                              <Typography component="span">Оператор: {item.user?.username || "неизвестно"}</Typography>
                              {item.confirmedAt && <Typography component="span">Подтверждено: {new Date(item.confirmedAt).toLocaleString("ru-RU")} пользователем {item.confirmedBy?.username || item.confirmedByUserId}</Typography>}
                            </Stack>
                          }
                        />
                      </ListItem>
                    ))}
                  </List>
                )}
              </Stack>
            </CardContent>
          </Card>
        </Box>
      </Container>

      <Dialog open={Boolean(selectedItem)} onClose={closeItem} maxWidth="md" fullWidth>
        <DialogTitle>Карточка записи</DialogTitle>
        <DialogContent dividers>
          {selectedItem && (
            <Stack spacing={2}>
              <Typography color="text.secondary">Проверьте распознанную команду, при необходимости исправьте текст, выберите нужную команду и подтвердите результат.</Typography>
              <TextField label="Результат распознавания" multiline minRows={4} value={editText} onChange={(event) => setEditText(event.target.value)} fullWidth />
              <TextField select label="Команда из справочника" value={editCommandId} onChange={(event) => {
                const nextId = event.target.value;
                setEditCommandId(nextId);
                const selectedCommand = commands.find((command) => String(command.id) === String(nextId));
                if (selectedCommand) {
                  setEditCommand(selectedCommand.name);
                }
              }} fullWidth>
                <MenuItem value="">Не выбрано</MenuItem>
                {commands.map((command) => (
                  <MenuItem key={command.id} value={command.id}>
                    {command.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField label="Поле команды" value={editCommand} onChange={(event) => setEditCommand(event.target.value)} fullWidth />
              <TextField label="Параметры" value={editParameters} onChange={(event) => setEditParameters(event.target.value)} fullWidth />
              {audioLoading ? (
                <Stack direction="row" spacing={2} alignItems="center">
                  <CircularProgress size={20} />
                  <Typography>Загружаю аудио...</Typography>
                </Stack>
              ) : (
                audioUrl && <audio controls src={audioUrl} style={{ width: "100%" }} />
              )}
              <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 180 }}>
                <CheckCircleIcon color={selectedItem.confirmed ? "success" : "disabled"} />
                <Typography>{selectedItem.confirmed ? "Результат подтвержден" : "Ожидает подтверждения"}</Typography>
              </Stack>
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={closeItem}>Закрыть</Button>
          {selectedItem && (
            <Button color="error" variant="outlined" startIcon={<DeleteIcon />} onClick={() => removeItem(selectedItem.id, true)} disabled={loading}>
              Удалить запись
            </Button>
          )}
          <Button variant="outlined" onClick={() => saveItem(false)} disabled={loading}>
            Сохранить правки
          </Button>
          <Button variant="contained" onClick={() => saveItem(true)} disabled={loading}>
            Подтвердить результат
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={usersDialogOpen} onClose={() => setUsersDialogOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>Управление пользователями</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={3}>
            <Stack spacing={1.5}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Создание пользователя
              </Typography>
              <TextField label="Логин" value={userForm.username} onChange={handleFieldChange(setUserForm, "username")} fullWidth />
              <TextField label="Пароль" type="password" value={userForm.password} onChange={handleFieldChange(setUserForm, "password")} fullWidth />
              <TextField select label="Роль" value={userForm.role} onChange={handleFieldChange(setUserForm, "role")} fullWidth>
                <MenuItem value="operator">Оператор</MenuItem>
                <MenuItem value="admin">Администратор</MenuItem>
              </TextField>
              <Button variant="contained" startIcon={<PersonAddIcon />} onClick={createUser} sx={{ alignSelf: "flex-start" }}>
                Создать пользователя
              </Button>
            </Stack>

            <Divider />

            <Stack spacing={2}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Пользователи
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>ID</TableCell>
                    <TableCell>Логин</TableCell>
                    <TableCell>Роль</TableCell>
                    <TableCell>Создан</TableCell>
                    <TableCell align="right">Действия</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pagedUsers.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>{row.id}</TableCell>
                      <TableCell>{row.username}</TableCell>
                      <TableCell>{roleLabels[row.role] || row.role}</TableCell>
                      <TableCell>{new Date(row.createdAt).toLocaleString("ru-RU")}</TableCell>
                      <TableCell align="right">
                        <Button color="error" variant="outlined" size="small" startIcon={<DeleteIcon />} onClick={() => removeUser(row.id)}>
                          Удалить
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination
                count={Math.max(1, Math.ceil(users.length / PAGE_SIZE))}
                page={usersPage}
                onChange={(_, page) => setUsersPage(page)}
                color="primary"
                sx={{ alignSelf: "center" }}
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUsersDialogOpen(false)}>Закрыть</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={commandsDialogOpen} onClose={() => setCommandsDialogOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>Управление командами</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={3}>
            <Stack spacing={1.5}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Добавление команды
              </Typography>
              <TextField label="Название команды" value={commandForm.name} onChange={handleFieldChange(setCommandForm, "name")} fullWidth />
              <TextField
                label="Варианты распознавания"
                value={commandForm.aliases}
                onChange={handleFieldChange(setCommandForm, "aliases")}
                placeholder="через запятую, например: отменить, атменить"
                fullWidth
              />
              <Button variant="contained" startIcon={<PlaylistAddIcon />} onClick={createCommand} sx={{ alignSelf: "flex-start" }}>
                Добавить команду
              </Button>
            </Stack>

            <Divider />

            <Stack spacing={2}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Команды
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>ID</TableCell>
                    <TableCell>Команда</TableCell>
                    <TableCell>Варианты распознавания</TableCell>
                    <TableCell align="right">Действия</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pagedCommands.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>{row.id}</TableCell>
                      <TableCell>{row.name}</TableCell>
                      <TableCell>{(row.aliases || []).map((alias) => alias.value).join(", ")}</TableCell>
                      <TableCell align="right">
                        <Button color="error" variant="outlined" size="small" startIcon={<DeleteIcon />} onClick={() => removeCommand(row.id)}>
                          Удалить
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination
                count={Math.max(1, Math.ceil(commands.length / PAGE_SIZE))}
                page={commandsPage}
                onChange={(_, page) => setCommandsPage(page)}
                color="primary"
                sx={{ alignSelf: "center" }}
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCommandsDialogOpen(false)}>Закрыть</Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={toast.open}
        autoHideDuration={5000}
        onClose={() => setToast((current) => ({ ...current, open: false }))}
        anchorOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <Alert onClose={() => setToast((current) => ({ ...current, open: false }))} severity={toast.severity} variant="filled" sx={{ width: "100%" }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default App;
