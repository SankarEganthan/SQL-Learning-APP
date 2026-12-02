@echo off
REM Runs all setup scripts with sqlcmd.  Usage: 00_RunAll.cmd [server]   e.g. 00_RunAll.cmd .\SQLEXPRESS
set SRV=%1
if "%SRV%"=="" set SRV=localhost
sqlcmd -S %SRV% -E -C -b -i 01_CreateDatabase.sql || goto :err
sqlcmd -S %SRV% -E -C -b -i 02_SeedData.sql || goto :err
echo.
echo Done. Optional big table for the indexing module: sqlcmd -S %SRV% -E -C -i 03_BigData.sql
goto :eof
:err
echo FAILED - see the error above.
exit /b 1
