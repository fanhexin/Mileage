using Bonjour;

namespace WahooDirconManager;

public class ResolveData
{
	public uint InterfaceIndex;

	public string ServiceName;

	public string RegistrationType;

	public string Domain;

	public string FullName;

	public string HostName;

	public int Port;

	public TXTRecord TxtRecord;

	public override string ToString()
	{
		return FullName;
	}
}
